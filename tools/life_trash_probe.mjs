// Sample the page's rig and sculpted hands at 60 Hz, with the same route
// steering and life clock used in the apartment. Coordinates are centimetres.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from './motion_fixture.mjs';
import { applyKitchenPhoto } from '../docs/kitchen_photo.js';
import { createNav, TRASH_BIN } from '../docs/fpv_nav.js';
import { houseStation } from '../docs/life_house.js';
import { trashBeat, TRASH_LID_ANGLE } from '../docs/life_trash.js';
import { createLife, storyAt, station as housePoint } from '../docs/owner_life.js';
import { steerRoute, consumeRoute } from '../docs/fpv_route.js';
import { travelSpeed } from '../docs/life_transition.js';
import { createStride } from '../docs/fpv_stride.js';

const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture);
const starts=[[896,163],[776,600],[400,320],[314,653]];
const bed=model.furniture.find(f=>f.id==='和室-4');
const furnished=['tv','desk','cook'].map(id=>housePoint(id,model.furniture,nav,nav.spawn()).end);
furnished.push(nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y}));
const allStarts=[...starts.map(([x,y])=>nav.nearestFree({x,y})),...furnished.map(p=>nav.nearestFree(p))];
const allStations=allStarts.map(p=>houseStation('trash',model.furniture,nav,p));
const stations=allStations.slice(0,starts.length);
if(!stations[0])throw Error('Unreachable reference station');
const {THREE:T,avatar,bone}=await load();
const fetchLocal=globalThis.fetch;
globalThis.fetch=async request=>{
  const url=typeof request==='string'?request:request.url;
  if(!url.startsWith('file:'))throw Error('Only local fixtures are permitted');
  return new Response(readFileSync(fileURLToPath(url)));
};
let sculpt;
try{
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {mountHands}=await import('../docs/owner_hands.js');
  const loader=new GLTFLoader().register(()=>({name:'no-textures',loadTexture:()=>Promise.resolve(new T.Texture())}));
  const bytes=readFileSync(new URL('../docs/assets/owner-hand.glb',import.meta.url));
  sculpt=mountHands(T,avatar.root,await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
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
const handBones=new Map(mesh.skeleton.bones.map(b=>[b.name,b]));
const hb=name=>handBones.get(name);
const bind=mesh.skeleton.boneInverses;
const bindWorld=new Map(mesh.skeleton.bones.map((b,i)=>[b,bind[i].clone().invert()]));
const restQ=new Map(mesh.skeleton.bones.map(b=>{
  const m=bindWorld.get(b).clone(), parent=bindWorld.get(b.parent);
  if(parent)m.premultiply(parent.clone().invert());
  return [b,q().setFromRotationMatrix(m)];
}));
const bendOf=(side,f)=>['a','b','c'].reduce((n,j)=>{
  const b=hb('fseg-'+side+'-'+f+'-'+j);
  return n+(b?b.quaternion.angleTo(restQ.get(b))*180/Math.PI:0);
},0);
// Select the drawn vertices at each distal tip in bind space. Their posed
// centroid follows the sculpted surface, including the fitted thumb.
const tips=new Map(), si=mesh.geometry.attributes.skinIndex, sw=mesh.geometry.attributes.skinWeight;
for(const side of ['l','r'])for(const name of ['fseg-'+side+'-0-c','hand-thumb-'+side+'-b']){
  const b=hb(name), idx=mesh.skeleton.bones.indexOf(b), origin=bindWorld.get(b), at=v().setFromMatrixPosition(origin);
  const candidates=[];
  for(let j=0;j<si.count;j++){
    let weight=0;for(let k=0;k<4;k++)if(si.getComponent(j,k)===idx)weight+=sw.getComponent(j,k);
    if(weight<.65)continue;
    const p=v().fromBufferAttribute(mesh.geometry.attributes.position,j).applyMatrix4(mesh.bindMatrix);
    candidates.push([j,p.distanceToSquared(at)]);
  }
  candidates.sort((a,b)=>b[1]-a[1]);tips.set(name,candidates.slice(0,12).map(a=>a[0]));
}
function tip(name){
  const out=v(), ids=tips.get(name);
  for(const j of ids){mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld);out.add(vert);}
  return out.multiplyScalar(1/(ids.length||1));
}
function hit(key,pose,p){if(!process.env.TRASH_HITS)return;const k=key+'/'+(pose.leg??0)+'/'+pose.t.toFixed(3)+'/'+pose.stow?.toFixed(3);if(Object.keys(hits).length<45)hits[k]=[...p.toArray().map(x=>+x.toFixed(1))];}
const outfit=avatar.root.getObjectByName('outfit-baked');
const clothing=outfit?[...new Set(outfit.geometry.index.array)]:[];
const bodyIndices=clothing.filter((_,i)=>i%32===0);
Object.assign(result,{binBodyHits:0,binDepth:0,binHandShellHits:0,bagBodyHits:0,lidFrames:0,
  lidMaxGap:0,lidMinGap:Infinity,closeMaxGap:0,closeMinGap:Infinity,closeFrames:0,tripSeconds:0,walkSeconds:0});
// What stands round the bin: the iron rack as rooms_home.js draws it, its hanging board, and the glass pane.
const around=[], rack=model.furniture.find(f=>f.id==='廚房-12');
{
  const {x,y,w,d}=rack, ex=w/2-2, ez=d/2-2;
  for(const sx of [-1,1])for(const sz of [-1,1])around.push([x+sx*ex-1.2,x+sx*ex+1.2,8,180,y+sz*ez-1.2,y+sz*ez+1.2]);
  for(let k=0;k<4;k++){
    const h=15+k*160/3;
    for(const side of [-1,1]){
      around.push([x-ex,x+ex,h-1.1,h+1.1,y+side*ez-.5,y+side*ez+.5]);
      around.push([x+side*ex-.5,x+side*ex+.5,h-1.1,h+1.1,y-ez,y+ez]);
    }
  }
  around.push([219,239,84.7,114.7,573,575.4],[253,352,2,205,520.3,521.3]);
}
// Does the edge a-b (indices into `at`) pass through the box?
function through(at,a,b,box){
  let t0=0,t1=1;
  for(let i=0;i<3;i++){
    const o=at[a+i],d=at[b+i]-o,lo=box[2*i],hi=box[2*i+1];
    if(Math.abs(d)<1e-9){if(o<lo||o>hi)return false;continue;}
    const u=(lo-o)/d,w=(hi-o)/d;t0=Math.max(t0,Math.min(u,w));t1=Math.min(t1,Math.max(u,w));
    if(t0>t1)return false;
  }
  return true;
}
function touches(m){
  const n=m.geometry.attributes.position.count, at=new Float32Array(n*3), index=m.geometry.index.array;
  for(let i=0;i<n;i++)m.getVertexPosition(i,vert).applyMatrix4(m.matrixWorld).toArray(at,i*3);
  for(let i=0;i<index.length;i+=3)for(let e=0;e<3;e++){
    const a=index[i+e]*3,b=index[i+(e+1)%3]*3;
    if(at[a]>262&&at[a+2]>535||at[a+2]>590)continue;   // nowhere near either of them
    if(around.some(box=>through(at,a,b,box)))return true;
  }
  return false;
}
result.standFrames=result.rackBodyHits=result.rackHandHits=0;
let previous=null, previousFeet=null, previousPose=null, wasWalking=false, stillFrames=0, previousYaw=null;
Object.assign(result,{rimViolations:0,minExitBottom:Infinity,walkSwing:0,settledFootDrift:0,plantedStep:0,plantedFrames:0});
Object.assign(result,{carryArmMax:0,fistBendMin:Infinity,palmAngleMax:0,knotTipMax:0,knotOpposed:0,knotFrames:0});
Object.assign(result,{carryStopStep:0,normalStopStep:0,normalSettledStep:0,carrySettledStep:0});
function sample(p,yaw,pose,walking,footing,walked,measure=true,normal=false){
  avatar.update({visible:true,dt:1/60,x:p.x,z:p.y,yaw,life:pose,walking,footing,
    floorWalk:walking,freeWalk:true,walkDistance:walked,automatic:!normal,approach:pose?.id});
  sculpt.update(pose,1/60,false);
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
          // A foot he lifts to square his stance is a step; only one on the floor can slide.
          if(feet[i].y<5&&previousFeet[i].y<5)result.plantedStep=Math.max(result.plantedStep,drift);
          if(!i)result.plantedFrames++;
        }
        if(!wasWalking&&stillFrames>18&&drift>result.settledFootDrift){result.settledFootDrift=drift;result.footAt=JSON.stringify({leg:pose.leg,t:pose.t,stow:pose.stow,stillFrames});}
      }
      const bag=avatar.root.getObjectByName('trash-bag');
      if(bag?.visible&&bag.parent.visible){
        const centre=bag.getWorldPosition(v()), bottom=centre.y-29;
        if(pose.leg===1&&pose.t<8.1&&pose.stow!=null){
          const gap=hands[1].distanceTo(centre);
          if(bottom>.5)result.stopGrip=Math.max(result.stopGrip??0,gap);
          if(gap>10)result.stopRelease??=bottom;
        }
        const offset=Math.hypot(centre.x-TRASH_BIN.x,centre.z-TRASH_BIN.y);
        if((pose.leg??0)===0&&pose.t>=5.9&&offset>1){
          result.minExitBottom=Math.min(result.minExitBottom,bottom);
          if(bottom<44)result.rimViolations++;
        }
        if(walking&&pose.leg===1&&pose.stow==null)
          result.walkSwing=Math.max(result.walkSwing,Math.abs(bag.quaternion.z));
        if(pose.leg===1&&pose.stow==null&&pose.t<8.5){
          const down=pos('upperlegr').sub(pos('neck')).normalize();
          const arm=pos('lowerarmr').sub(pos('upperarmr')).normalize();
          const spine=pos('upperlegr').lerp(pos('upperlegl'),.5).sub(pos('neck'));
          const trunkAngle=spine.angleTo(arm)*180/Math.PI;
          if(trunkAngle>(result.trunkArmMax||0)){
            result.trunkArmMax=trunkAngle;
            result.trunkAt={t:pose.t,walking,x:p.x,y:p.y,yaw};
          }
          const degrees=down.angleTo(arm)*180/Math.PI;
          if(degrees>result.carryArmMax){
            result.carryArmMax=degrees;
            result.armAt={t:pose.t,walking,arm:arm.toArray(),down:down.toArray()};
          }
          for(let f=0;f<4;f++)result.fistBendMin=Math.min(result.fistBendMin,bendOf('r',f));
          const palmBone=bone('palmr'), normal=v(0,0,-1).applyQuaternion(palmBone.getWorldQuaternion(q()));
          const towards=centre.clone().sub(palmBone.getWorldPosition(v())).normalize();
          result.palmAngleMax=Math.max(result.palmAngleMax,normal.angleTo(towards)*180/Math.PI);
        }
      }
      if((pose.leg??0)===0&&pose.t>=3.8&&pose.t<=5.6&&pose.stow==null){
        for(const side of ['l','r']){
          const index=tip('fseg-'+side+'-0-c'), thumb=tip('hand-thumb-'+side+'-b');
          const neck=bag.getWorldPosition(v()), gap=index.distanceTo(thumb);
          result.knotTipMax=Math.max(result.knotTipMax,gap);
          if(index.clone().sub(neck).dot(thumb.clone().sub(neck))<0)result.knotOpposed++;
          result.knotFrames++;
        }
      }
      // Sample drawn clothing and hands against the bin's tapered shell.
      if(!walking&&result.frames%10===0&&Math.hypot(p.x-TRASH_BIN.x,p.y-TRASH_BIN.y)<70){
        result.standFrames++;
        if(outfit&&touches(outfit)){result.rackBodyHits++;hit('rack',pose,vert);}
        if(touches(mesh)){result.rackHandHits++;hit('rackHand',pose,vert);}
      }
      if(FULL||result.frames%10===0){
        const shell=p=>{
          if(p.y<.5||p.y>42)return false;
          const k=.8+.2*p.y/42, d=Math.max(Math.abs(p.x-TRASH_BIN.x)-15.25*k,Math.abs(p.z-TRASH_BIN.y)-12.5*k);
          return d>-.8&&d<.4;
        };
        // Every clothing vertex against the whole tapered bin, not only its skin.
        if(Math.hypot(p.x-TRASH_BIN.x,p.y-TRASH_BIN.y)<75)for(const j of clothing){
          outfit.getVertexPosition(j,vert).applyMatrix4(outfit.matrixWorld);
          if(vert.y<.5||vert.y>42)continue;
          const k=.8+.2*vert.y/42, d=Math.max(Math.abs(vert.x-TRASH_BIN.x)-15.25*k,Math.abs(vert.z-TRASH_BIN.y)-12.5*k);
          if(d<0){result.binBodyHits++;result.binDepth=Math.max(result.binDepth,-d);hit('body',pose,vert);}
        }
        for(const j of bodyIndices){
          outfit.getVertexPosition(j,vert).applyMatrix4(outfit.matrixWorld);
          if(bag?.visible&&bag.parent.visible){
            local.copy(vert).applyMatrix4(bag.matrixWorld.clone().invert());
            if(local.y>=-26&&local.y<=-6&&Math.hypot(local.x,local.z)<Math.max(7,11.5-Math.max(0,-20-local.y)*.25-Math.max(0,local.y+20)/9-Math.max(0,local.y+11)*.79)){result.bagBodyHits++;hit('bag',pose,vert);}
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
          local.copy(vert).sub(v(TRASH_BIN.x,44,TRASH_BIN.y-12)).applyAxisAngle(axis,-angle).sub(v(0,1,21));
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
        let gap=Infinity,nearest=null;
        for(let j=0;j<mesh.geometry.attributes.position.count;j+=4){
          mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
          if(vert.y>=-29&&vert.y<=3){
            const profile=[[-29,0],[-28.8,6],[-26,10],[-20,11.5],[-11,10.5],[-6,6],[-3,2],[0,1.7],[3,1]];
            let radius=1;
            for(let k=1;k<profile.length;k++)if(vert.y<=profile[k][0]){
              const [a,r]=profile[k-1],[b,s]=profile[k];radius=r+(s-r)*(vert.y-a)/(b-a);break;
            }
            const d=Math.hypot(vert.x,vert.z)-radius;
            if(d<gap){gap=d;nearest=vert.clone();}
          }
        }
        if(Number.isFinite(gap)){
            if(process.env.TRASH_ANGLES&&gap<result.minGap)
              angles['bag:'+gap.toFixed(2)]=[pose.t,nearest.x,nearest.y,nearest.z].map(n=>+n.toFixed(2));
            result.contactFrames++;result.maxGap=Math.max(result.maxGap,gap);result.minGap=Math.min(result.minGap,gap);
        }
      }
    }
  }
  wasWalking=walking;previous=hands;previousFeet=feet;previousPose={id:pose?.id,leg:pose?.leg??0,t:pose?.t,stow:pose?.stow};
}
globalThis.window={addEventListener(){}};
globalThis.document={createElement:()=>({style:{}})};
// TRASH_FULL: every frame and every start, without the stops.
const FULL=!!process.env.TRASH_FULL;
const dt=1/60, station=stations[0];
// Start at the bin so all three stops and both long walks are covered.
function run(stopFrame=null,startIndex=-1,compareWalk=false,baseline=false){
  let scene,p=startIndex<0?{...station.stops[0].end}:{...allStarts[startIndex]},yaw=startIndex<0?station.stops[0].yaw:0,bodyYaw=yaw,speed=0,walked=0,walkSeconds=0;
  const stride=createStride();
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,
    begin(id){if(id!=='trash')return null;scene=structuredClone(allStations[startIndex<0?0:startIndex]);if(startIndex<0)scene.path=[];else scene.path.pace=scene.pace;scene.end=scene.stops[0].end;return scene;},stop(){}});
  if(!life.ask('trash'))throw Error('Cannot start trash');
  previous=null;previousFeet=null;
  for(let i=0;i<90;i++)sample(p,yaw,null,false,null,0,false);
  let stopped=false,after=0,frame=0;
  for(;frame<6000;frame++){
    if(stopFrame!==null&&frame===stopFrame){life.cancel();stopped=true;if(!baseline)result.stops++;}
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
    // Draw the approach too. Skipping it makes a ready rig look like an
    // import that arrived one second before the interruption.
    if(stopFrame!==null&&frame<stopFrame-60){
      sample(p,bodyYaw,baseline?null:pose,walking,footing,walked,false,baseline);
    }else{
      const before=previousFeet;
      sample(p,bodyYaw,baseline?null:pose,walking,footing,walked,(FULL||startIndex<0)&&!baseline,baseline);
      if(compareWalk&&stopped&&before&&after<120){
        const d=Math.max(...previousFeet.map((p,i)=>p.distanceTo(before[i])));
        const key=baseline?'normalStopStep':'carryStopStep';
        if(result[key]<d){result[key]=d;result[key+'At']=after;}
        if(after>=40){
          const settled=baseline?'normalSettledStep':'carrySettledStep';
          result[settled]=Math.max(result[settled],d);
        }
      }
    }
    if(startIndex>=0&&pose?.id==='trash'&&pose.t>.15){
      const key=startIndex<starts.length?'arrivals':'furnishedArrivals';
      result[key]=(result[key]??0)+1;if(!FULL)break;
    }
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
for(const f of FULL?[]:targets)run(f,-1,f===walk[Math.floor(walk.length/2)]?.frame);
// How far a foot slides depends on where in the stride he is stopped: compare over a whole stride.
for(const n of FULL?[]:[14,28,42])run(walk[Math.floor(walk.length/2)+n].frame,-1,true);
for(const n of FULL?[]:[0,14,28,42])run(walk[Math.floor(walk.length/2)+n].frame,-1,true,true);
for(let i=0;i<stations.length;i++)if(stations[i])run(null,i);
for(let i=stations.length;i<allStations.length;i++)if(allStations[i])run(null,i);
result.unreachable=stations.map((s,i)=>s?null:i).filter(i=>i!==null).join(',')||'none';
for(const k of Object.keys(result))if(typeof result[k]==='number'){if(!Number.isFinite(result[k]))result[k]=null;else result[k]=+result[k].toFixed(3);}
console.log(JSON.stringify(result));


if(process.env.TRASH_HITS)console.error(hits);

if(process.env.TRASH_ANGLES)console.error(angles);
