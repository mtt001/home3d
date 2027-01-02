// Sample the page's rig and sculpted hands at 60 Hz, with the same route
// steering and life clock used in the apartment. Coordinates are centimetres.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from './motion_fixture.mjs';
import { applyKitchenPhoto } from '../docs/kitchen_photo.js';
import { createNav } from '../docs/fpv_nav.js';
import { houseStation } from '../docs/life_house.js';
import { trashBeat, TRASH_LID_ANGLE } from '../docs/life_trash.js';
import { createLife, storyAt } from '../docs/owner_life.js';
import { steerRoute, consumeRoute } from '../docs/fpv_route.js';
import { travelSpeed } from '../docs/life_transition.js';
import { createStride } from '../docs/fpv_stride.js';

const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture);
const starts=[[896,163],[776,600],[400,320],[314,653]];
const stations=starts.map(([x,y])=>houseStation('trash',model.furniture,nav,nav.nearestFree({x,y})));
if(!stations[0])throw Error('Unreachable reference station');
const {THREE:T,avatar,bone}=await load();
const fetchLocal=globalThis.fetch;
globalThis.fetch=async request=>{
  const url=typeof request==='string'?request:request.url;
  if(!url.startsWith('file:'))throw Error('Only local fixtures are permitted');
  return new Response(readFileSync(fileURLToPath(url)));
};
try{
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {mountHands}=await import('../docs/owner_hands.js');
  const loader=new GLTFLoader().register(()=>({name:'no-textures',loadTexture:()=>Promise.resolve(new T.Texture())}));
  const bytes=readFileSync(new URL('../docs/assets/owner-hand.glb',import.meta.url));
  mountHands(T,avatar.root,await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
}finally{globalThis.fetch=fetchLocal;}
const mesh=avatar.root.getObjectByName('owner-hands');
if(!mesh)throw Error('Sculpted hands missing');
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), q=()=>new T.Quaternion();
const pos=n=>bone(n).getWorldPosition(v());
const palm=side=>pos('palm'+side).add(v(0,5,-2.2).applyQuaternion(bone('palm'+side).getWorldQuaternion(q())));
const wrist=side=>{
  const d=pos('palm'+side).sub(pos('lowerarm'+side)).normalize()
    .applyQuaternion(bone('palm'+side).getWorldQuaternion(q()).invert());
  return [Math.abs(Math.atan2(d.z,d.y)*180/Math.PI),Math.abs(Math.atan2(d.x,d.y)*180/Math.PI)];
};
const result={starts:stations.length,stops:0,frames:0,contactFrames:0,maxHandStep:0,maxFlex:0,maxSide:0,
  maxGap:0,minGap:Infinity,maxBack:0,maxFootDrift:0,bagAfterStop:0};
const vert=v(), local=v(), hits={}, angles={};
function hit(key,pose,p){if(!process.env.TRASH_HITS)return;const k=key+'/'+(pose.leg??0)+'/'+Math.floor(pose.t*2)/2;if(Object.keys(hits).length<45)hits[k]=[...p.toArray().map(x=>+x.toFixed(1))];}
const outfit=avatar.root.getObjectByName('outfit-baked');
const bodyIndices=outfit?[...new Set(outfit.geometry.index.array)].filter((_,i)=>i%32===0):[];
Object.assign(result,{binBodyHits:0,binHandShellHits:0,bagBodyHits:0,lidFrames:0,
  lidMaxGap:0,lidMinGap:Infinity,closeMaxGap:0,closeMinGap:Infinity,closeFrames:0,tripSeconds:0,walkSeconds:0});
let previous=null, previousFeet=null, previousPose=null, wasWalking=false, stillFrames=0, previousYaw=null;
Object.assign(result,{rimViolations:0,minExitBottom:Infinity,walkSwing:0,settledFootDrift:0,plantedStep:0,plantedFrames:0});
function sample(p,yaw,pose,walking,footing,walked,measure=true){
  avatar.update({visible:true,dt:1/60,x:p.x,z:p.y,yaw,life:pose,walking,footing,
    floorWalk:walking,freeWalk:true,walkDistance:walked,automatic:true,approach:pose?.id});
  avatar.root.parent.updateMatrixWorld(true);
  stillFrames=walking||previousYaw!=null&&Math.abs(Math.atan2(Math.sin(yaw-previousYaw),Math.cos(yaw-previousYaw)))>.0001?0:stillFrames+1;
  previousYaw=yaw;
  const hands=[palm('l'),palm('r')];
  const feet=[pos('footl'),pos('footr')];
  if(measure){
    result.frames++;
    if(previous)for(let i=0;i<2;i++){
      const step=hands[i].distanceTo(previous[i]);
      if(step>result.maxHandStep){
        result.maxHandStep=step;
        result.maxHandAt=JSON.stringify({side:i,pose:pose?.id,leg:pose?.leg??0,t:pose?.t,stow:pose?.stow,previous:previousPose});
      }
    }
    if(pose?.id==='trash'){
      for(const side of ['l','r']){
        const [flex,lat]=wrist(side);
        result.maxFlex=Math.max(result.maxFlex,flex);result.maxSide=Math.max(result.maxSide,lat);
      }
      const trunk=pos('neck').sub(pos('upperlegl').add(pos('upperlegr')).multiplyScalar(.5));
      result.maxBack=Math.max(result.maxBack,Math.abs(Math.atan2(trunk.dot(v(Math.sin(yaw),0,-Math.cos(yaw))),trunk.y)*180/Math.PI));
      if(!walking&&previousFeet)for(let i=0;i<2;i++){
        const drift=feet[i].distanceTo(previousFeet[i]);
        result.maxFootDrift=Math.max(result.maxFootDrift,drift);
        // Report the braking interval above as well as work after both feet land.
        if(stillFrames>=40){
          result.plantedStep=Math.max(result.plantedStep,drift);
          if(!i)result.plantedFrames++;
        }
        if(!wasWalking&&stillFrames>18&&drift>result.settledFootDrift){result.settledFootDrift=drift;result.footAt=JSON.stringify({leg:pose.leg,t:pose.t,stow:pose.stow,stillFrames});}
      }
      const bag=avatar.root.getObjectByName('trash-bag');
      if(bag?.visible&&bag.parent.visible){
        const centre=bag.getWorldPosition(v()), bottom=centre.y-29;
        const offset=Math.hypot(centre.x-120,centre.z-554);
        if((pose.leg??0)===0&&pose.t>=5.9&&offset>1){
          result.minExitBottom=Math.min(result.minExitBottom,bottom);
          if(bottom<44)result.rimViolations++;
        }
        if(walking&&pose.leg===1&&pose.stow==null)
          result.walkSwing=Math.max(result.walkSwing,Math.abs(bag.quaternion.z));
      }
      // Sample drawn clothing and hands against the bin's tapered shell.
      if(result.frames%10===0){
        const shell=p=>{
          if(p.y<.5||p.y>42)return false;
          const r=10.5+2.5*p.y/42, d=Math.hypot(p.x-120,p.z-554);
          return d>r-.8&&d<r+.4;
        };
        for(const j of bodyIndices){
          outfit.getVertexPosition(j,vert).applyMatrix4(outfit.matrixWorld);
          if(shell(vert)){result.binBodyHits++;hit('body',pose,vert);}
          if(bag?.visible&&bag.parent.visible){
            local.copy(vert).applyMatrix4(bag.matrixWorld.clone().invert());
            if(local.y>=-26&&local.y<=-6&&Math.hypot(local.x,local.z)<7){result.bagBodyHits++;hit('bag',pose,vert);}
          }
        }
        for(let j=0;j<mesh.geometry.attributes.position.count;j+=12){
          mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld);
          if(shell(vert)){result.binHandShellHits++;hit('hand',pose,vert);}
        }
      }
      // Signed distance from the drawn right hand to the moving lid handle.
      const opening=(pose.leg??0)===0&&pose.t>=.85&&pose.t<=1.7;
      const closing=pose.leg===2&&pose.t>=14.9&&pose.t<=15.55;
      if(pose.stow==null&&(opening||closing)){
        const angle=-TRASH_LID_ANGLE*trashBeat(pose).open, axis=v(1,0,0);
        let gap=Infinity,nearest=null;
        for(let j=0;j<mesh.geometry.attributes.position.count;j+=4){
          mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld);
          if(vert.distanceTo(hands[1])>25)continue;
          local.copy(vert).sub(v(120,44,542)).applyAxisAngle(axis,-angle).sub(v(0,1,21));
          const x=Math.abs(local.x)-3.5,y=Math.abs(local.y)-.4,z=Math.abs(local.z)-1.2;
          const d=Math.hypot(Math.max(0,x),Math.max(0,y),Math.max(0,z))+Math.min(0,Math.max(x,y,z));
          if(d<gap){gap=d;nearest=local.clone();}
        }
        if(Number.isFinite(gap)){
          if(process.env.TRASH_ANGLES)angles[(opening?'open':'close')+':'+Math.round(-angle*10)]=[gap,...nearest.toArray()].map(n=>+n.toFixed(2));
          if(opening){result.lidFrames++;result.lidMaxGap=Math.max(result.lidMaxGap,gap);
            result.lidMinGap=Math.min(result.lidMinGap,gap);}
          else{result.closeFrames++;result.closeMaxGap=Math.max(result.closeMaxGap,gap);
            result.closeMinGap=Math.min(result.closeMinGap,gap);}
        }
      }
      // Measure the nearest drawn right-hand vertex to the neck of the bag
      // during the carry, in the bag's own frame.
      if(bag?.visible&&bag.parent.visible&&pose.leg===1&&pose.stow==null&&pose.t>=8&&pose.t<8.5){
        const inv=bag.matrixWorld.clone().invert();
        let gap=Infinity;
        for(let j=0;j<mesh.geometry.attributes.position.count;j+=4){
          mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
          if(vert.y>=-29&&vert.y<=3){
            const profile=[[-29,0],[-28.8,6],[-26,10],[-20,11.5],[-11,10.5],[-6,6],[-3,2],[0,1.7],[3,1]];
            let radius=1;
            for(let k=1;k<profile.length;k++)if(vert.y<=profile[k][0]){
              const [a,r]=profile[k-1],[b,s]=profile[k];radius=r+(s-r)*(vert.y-a)/(b-a);break;
            }
            const d=Math.hypot(vert.x,vert.z)-radius;
            gap=Math.min(gap,d);
          }
        }
        if(Number.isFinite(gap)){
            result.contactFrames++;result.maxGap=Math.max(result.maxGap,gap);result.minGap=Math.min(result.minGap,gap);
        }
      }
    }
  }
  wasWalking=walking;previous=hands;previousFeet=feet;previousPose={id:pose?.id,leg:pose?.leg??0,t:pose?.t,stow:pose?.stow};
}
globalThis.window={addEventListener(){}};
globalThis.document={createElement:()=>({style:{}})};
const dt=1/60, station=stations[0];
// Start at the bin so all three stops and both long walks are covered.
function run(stopFrame=null,startIndex=-1){
  let scene,p=startIndex<0?{...station.stops[0].end}:nav.nearestFree({x:starts[startIndex][0],y:starts[startIndex][1]}),yaw=startIndex<0?station.stops[0].yaw:0,bodyYaw=yaw,speed=0,walked=0,walkSeconds=0;
  const stride=createStride();
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,
    begin(id){if(id!=='trash')return null;scene=structuredClone(stations[startIndex<0?0:startIndex]);if(startIndex<0)scene.path=[];else scene.path.pace=scene.pace;scene.end=scene.stops[0].end;return scene;},stop(){}});
  if(!life.ask('trash'))throw Error('Cannot start trash');
  previous=null;previousFeet=null;
  for(let i=0;i<90;i++)sample(p,yaw,null,false,null,0,false);
  let stopped=false,after=0,frame=0;
  for(;frame<6000;frame++){
    if(stopFrame!==null&&frame===stopFrame){life.cancel();stopped=true;result.stops++;}
    const path=scene.path, from={...p};
    if(life.facing!=null)yaw+=Math.atan2(Math.sin(life.facing-yaw),Math.cos(life.facing-yaw))*(1-Math.exp(-dt*6));
    let routeYaw=null;
    if(path?.length&&!stopped&&!life.holding){
      const plan=steerRoute(p,path,{yaw,facing:bodyYaw,speed,maxSpeed:travelSpeed(speed,p,path,dt),
        dt,nav,preservePath:true,brakeAtEnd:false});
      yaw=plan.yaw;routeYaw=plan.bodyYaw;speed=plan.speed;p=consumeRoute(p,path,plan.distance);
    }else speed=0;
    life.tick(dt,true,!!path?.length&&!stopped);
    const pose=life.pose;
    const walking=Math.hypot(p.x-from.x,p.y-from.y)>0;
    bodyYaw=routeYaw??yaw;
    const footing=walking?stride.advance({x:p.x,y:p.y,fromX:from.x,fromY:from.y,yaw:bodyYaw,dt}):null;
    if(!footing)stride.reset();
    walked+=Math.hypot(p.x-from.x,p.y-from.y);
    if(walking)walkSeconds+=dt;
    // Record the normal trip. For each interruption sample the preceding
    // second and the complete return of the hands.
    if(stopFrame!==null&&frame===Math.max(0,stopFrame-60)){previous=null;previousFeet=null;}
    if(startIndex>=0||stopFrame===null||frame>=stopFrame-60)
      sample(p,bodyYaw,pose,walking,footing,walked,startIndex<0);
    if(startIndex>=0&&pose?.id==='trash'&&pose.t>.15){result.arrivals=(result.arrivals??0)+1;break;}
    if(stopped&&++after>480){
      const bag=avatar.root.getObjectByName('trash-bag');
      if(pose?.id==='trash'||bag?.visible&&bag.parent.visible)result.bagAfterStop++;
      break;
    }
    if(!stopped&&!life.active&&!pose)break;
    if(stopFrame===null&&startIndex<0)timeline.push({frame,leg:pose?.id==='trash'?(pose.leg??0):-1,t:pose?.t??0,walking});
  }
  if(stopFrame===null&&startIndex<0){result.tripSeconds=frame/60;result.walkSeconds=walkSeconds;}
  if(frame>=6000)throw Error('Trip did not finish');
  life.reset();
}
// Resolve the same late module before sampling synchronous frames.
const initial=stations[0];
avatar.update({visible:true,dt:1/60,x:initial.stops[0].end.x,z:initial.stops[0].end.y,
  yaw:initial.yaw,life:{...initial,id:'trash',weight:1,t:0,choreography:true}});
await import('../docs/life_trash.js');
await new Promise(resolve=>setImmediate(resolve));
const timeline=[];
run();
const pick=(leg,t)=>timeline.reduce((best,p)=>p.leg===leg&&(!best||Math.abs(p.t-t)<Math.abs(best.t-t))?p:best,null)?.frame;
const walk=timeline.filter(p=>p.leg===1&&p.walking);
const targets=[...[[0,.4],[0,1.5],[0,2.8],[0,4.5],[0,6.8],[1,8],[1,9.5],[2,11.7],[2,13],[2,14.7],[2,15.5]].map(([l,t])=>pick(l,t)),
  walk[Math.floor(walk.length/2)]?.frame];
if(targets.some(n=>n==null))throw Error('Missing interruption phase');
for(const f of targets)run(f);
for(let i=0;i<stations.length;i++)if(stations[i])run(null,i);
result.unreachable=stations.map((s,i)=>s?null:i).filter(i=>i!==null).join(',')||'none';
for(const k of Object.keys(result))if(typeof result[k]==='number'){if(!Number.isFinite(result[k]))result[k]=null;else result[k]=+result[k].toFixed(3);}
console.log(JSON.stringify(result));


if(process.env.TRASH_HITS)console.error(hits);

if(process.env.TRASH_ANGLES)console.error(angles);
