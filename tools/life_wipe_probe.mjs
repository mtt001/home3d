// Measure the live rig at 60 Hz. Plan coordinates are centimetres.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from './motion_fixture.mjs';
import { houseStation } from '../docs/life_house.js';
import { createNav } from '../docs/fpv_nav.js';
import { steerRoute, consumeRoute } from '../docs/fpv_route.js';
import { travelSpeed } from '../docs/life_transition.js';
import { createStride } from '../docs/fpv_stride.js';
import { createLife, storyAt } from '../docs/owner_life.js';
const M = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const s = houseStation('wipe', M.furniture, nav, { x: 700, y: 300 });
const { THREE: T, avatar, bone } = await load();
// The normal Node fixture has no window, so mount the same sculpted hands explicitly.
const fetchLocal = globalThis.fetch;
globalThis.fetch = async (request, ...rest) => {
  const url = typeof request === 'string' ? request : request.url;
  if (!url.startsWith('file:')) throw Error('Network disabled in wipe probe');
  return new Response(readFileSync(fileURLToPath(url)));
};
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const hands = await import('../docs/owner_hands.js');
try {
  const loader = new GLTFLoader().register(() => ({ name: 'probe-no-textures', loadTexture: () => Promise.resolve(new T.Texture()) }));
  const bytes = readFileSync(new URL('../docs/assets/owner-hand.glb', import.meta.url));
  hands.mountHands(T, avatar.root, await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ''));
}
finally { globalThis.fetch = fetchLocal; }
const mesh = avatar.root.getObjectByName('owner-hands');

if (!mesh) throw Error('Sculpted hands unavailable');
const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z), q = () => new T.Quaternion();
const pos = n => bone(n).getWorldPosition(v());
const palm = side => pos('palm'+side).add(v(0,5,-2.2).applyQuaternion(bone('palm'+side).getWorldQuaternion(q())));
const wrist = side => {
  const d=pos('palm'+side).sub(pos('lowerarm'+side)).normalize().applyQuaternion(bone('palm'+side).getWorldQuaternion(q()).invert());
  return [Math.atan2(d.z,d.y)*180/Math.PI, Math.atan2(d.x,d.y)*180/Math.PI];
};
const table=M.furniture.find(i=>i.id==='客廳-4');
const c=Math.cos(table.angle), sn=Math.sin(table.angle);
const onTable=p=>{const x=p.x-table.x,z=p.z-table.y;return [c*x+sn*z,-sn*x+c*z]};
// Conservative footprints of the stationary tabletop objects in living_table.js.
const objects=[[-35,-19,4.3,4.3],[-25,-18,3.7,3.7],[-35,-8,3.2,3.2],
  [4,-19,9,6],[34,-20,9,6.5],[17,4,11.5,3.5],[-9,-3,14,9.5],[-28,-33,15,7],
  [47,6,3.1,3.1],[53,15,3.1,3.1],[30,16,3.8,3.8],[49,30,10.5,7.5],[4,13,7.5,3.25]];
const blocked=p=>{const [x,z]=onTable(p);return objects.some(([a,b,w,d])=>Math.abs(x-a)<=w&&Math.abs(z-b)<=d)&&p.y>=52&&p.y<72};
const vert=v();
const ranges = {}, maxima = {}, counts = {};
const range = (key, x) => {
  if (!Number.isFinite(x)) return;
  const r = ranges[key] ??= [Infinity, -Infinity];
  r[0]=Math.min(r[0],x); r[1]=Math.max(r[1],x);
};
const max = (key,x) => maxima[key]=Math.max(maxima[key]??0,x);
const count = key => counts[key]=(counts[key]??0)+1;
const up = v(0,1,0), soles = ['footl','footr'];
let prior=null, planted=null, lastRight=null, walking=false, footing=null, walked=0, previousFeet=null;
const first=s.stops[0];
for(let f=0;f<90;f++)avatar.update({visible:true,dt:1/60,x:first.end.x,z:first.end.y,yaw:first.yaw,life:null});
const flatFeet=soles.map(n=>bone(n).getWorldQuaternion(q()));
// The page fetches the chore module on first use. Let that import settle before
// sampling the synchronous 60 Hz frames, just as the page does between frames.
avatar.update({visible:true,dt:1/60,x:first.end.x,z:first.end.y,yaw:first.yaw,
  life:{...s,origin:{x:0,y:0},id:'wipe',choreography:true,weight:1,leg:0,t:0}});
await import('../docs/life_chores_rig.js');
await new Promise(resolve=>setImmediate(resolve));
const outfit=avatar.root.getObjectByName('outfit-baked');
const drawn=new Set(outfit.geometry.index.array);
const bodyVertices=[...drawn].filter((_,i)=>i%12===0);
const hitParts={};
const chairs=M.furniture.filter(i=>['chair','armchair','foldchair'].includes(i.category)&&Math.hypot(i.x-table.x,i.y-table.y)<220);
function inChair(p,i) {
  const x=p.x-i.x,z=p.z-i.y,a=i.angle||0;
  return p.y>2&&p.y<i.h-2&&Math.abs(x*Math.cos(a)+z*Math.sin(a))<i.w/2-2&&Math.abs(-x*Math.sin(a)+z*Math.cos(a))<i.d/2-2;
}
function inTable(a,b,h) {
  if(Math.abs(a)>61||Math.abs(b)>42)return false;
  if(h>=48&&h<=52)return true;
  if(h>=39&&h<=49&&Math.abs(a)<56&&Math.abs(b)<37)return true;
  if(h>=17.5&&h<=20.5&&Math.abs(a)<52&&Math.abs(b)<33)return true;
  return h>=0&&h<=47&&Math.abs(Math.abs(a)-52)<4.1&&Math.abs(Math.abs(b)-33)<4.1;
}
// Find the drawn vertices dominated by each right distal finger bone.
const digits = Array.from({length:4},(_,d)=>{
  const boneIndex=mesh.skeleton.bones.findIndex(b=>b.name.toLowerCase()==='fseg-r-'+d+'-b');
  const ids=[], si=mesh.geometry.attributes.skinIndex, sw=mesh.geometry.attributes.skinWeight;
  for(let j=0;j<si.count;j++)for(let k=0;k<4;k++)if(si.getComponent(j,k)===boneIndex&&sw.getComponent(j,k)>.5){ids.push(j);break;}
  return ids;
});
// Partition the sculpted mesh by its dominant hand bone. Test the drawn
// vertices against the opposite hand's triangles only when their bounds meet.
const geo=mesh.geometry, si=geo.attributes.skinIndex, sw=geo.attributes.skinWeight;
const sides=Array.from({length:si.count},(_,j)=>{
  let k=0;for(let n=1;n<4;n++)if(sw.getComponent(j,n)>sw.getComponent(j,k))k=n;
  return mesh.skeleton.bones[si.getComponent(j,k)].name.toLowerCase().includes('l') &&
    /(?:-l-|palml|middlehandl)/.test(mesh.skeleton.bones[si.getComponent(j,k)].name.toLowerCase())?1:0;
});
const triangles=[[],[]], ix=geo.index;
for(let j=0;j<ix.count;j+=3){
  const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)];
  triangles[sides[ids[0]]].push(ids);
}
const vertices=Array.from({length:si.count},()=>v()), boxes=[new T.Box3(),new T.Box3()];
const clothPoint=v(), rayHit=v(), ray=new T.Ray(v(),v(1,0,0));
function inside(p, side){
  if(!boxes[side].containsPoint(p))return false;
  ray.origin.copy(p);ray.origin.y+=.00013;ray.origin.z+=.00027;
  let hits=0;
  for(const [a,b,c] of triangles[side])
    if(ray.intersectTriangle(vertices[a],vertices[b],vertices[c],false,rayHit))hits++;
  return hits%2===1;
}
function drawnClearance(life){
  boxes[0].makeEmpty();boxes[1].makeEmpty();
  const cloth=avatar.root.getObjectByName('wipe-cloth');
  const visible=cloth&&cloth.visible&&cloth.parent.visible;
  const inverse=visible?cloth.matrixWorld.clone().invert():null;
  for(let j=0;j<vertices.length;j++){
    const p=vertices[j];mesh.getVertexPosition(j,p).applyMatrix4(mesh.matrixWorld);
    boxes[sides[j]].expandByPoint(p);
    const [a,b]=onTable(p);
    if(Math.abs(a)<61&&Math.abs(b)<42&&p.y>=39&&p.y<51.5)count('wholeTableHits');
    if(blocked(p))count('wholeObstacleHits');
    if(visible&&sides[j]===1){
      clothPoint.copy(p).applyMatrix4(inverse);
      if(Math.abs(clothPoint.x)<=6&&Math.abs(clothPoint.z)<=8&&clothPoint.y>=-.45&&clothPoint.y<=.725)count('leftClothVertices');
    }
  }
  if(boxes[0].intersectsBox(boxes[1])){
    count('handBoundsOverlap');
    for(let j=0;j<vertices.length;j++)if(inside(vertices[j],1-sides[j]))count('handInsideVertices');
  }
}
function frame(x,z,yaw,life, mode, f) {
  avatar.update({visible:true,dt:1/60,x,z,yaw,life,walking,footing,floorWalk:walking,freeWalk:true,walkDistance:walked,automatic:true,approach:life?.id});
  avatar.root.parent.updateMatrixWorld(true);
  const R=palm('r'), L=palm('l'), ahead=v(Math.sin(yaw),0,-Math.cos(yaw));
  const feet=soles.map(pos), trunk=pos('neck').sub(pos('upperlegl').add(pos('upperlegr')).multiplyScalar(.5));
  if(prior) {
    const dr=R.distanceTo(prior[0]),dl=L.distanceTo(prior[1]);
    max(mode+'RightStep',dr); max(mode+'LeftStep',dl);
  }
  prior=[R.clone(),L.clone()];
  if(life?.id==='wipe') {
    count('wholeFrames');
    for(const side of ['r','l']) {
      const w=wrist(side); range('whole'+side+'Flex',w[0]);range('whole'+side+'Side',w[1]);
    }
    drawnClearance(life);
    for(const side of ['r','l']){
      const elbow=pos('lowerarm'+side), end=pos('palm'+side);
      for(let j=0;j<=12;j++)if(blocked(elbow.clone().lerp(end,j/12)))count('wholeForearmHits');
    }
    const cloth=avatar.root.getObjectByName('wipe-cloth');
    if(cloth?.visible&&cloth.parent.visible)
      for(const x of [-6,0,6])for(const z of [-8,0,8])
        if(blocked(cloth.localToWorld(v(x,0,z))))count('wholeClothHits');
    for(const j of bodyVertices){
      outfit.getVertexPosition(j,vert).applyMatrix4(outfit.matrixWorld);
      const [a,b]=onTable(vert);
      if(chairs.some(i=>inChair(vert,i)))count('wholeChairHits');
      if(inTable(a,b,vert.y)&&vert.y<table.h-.5)count('wholeBodyHits');
    }
    if(process.env.WIPE_DEBUG) {
      const delta=[counts.handInsideVertices??0,counts.leftClothVertices??0,counts.wholeTableHits??0].map((n,i)=>n-before[i]);
      if(delta.some(Boolean)){
        const local=life.t-(life.stops?.[life.leg??0]?.at??0);
        const key=mode+':'+(life.stow!=null?'stow'+Math.floor(life.stow*4):'t'+Math.floor(local*4)/4);
        const b=buckets[key]??=[0,0,0];delta.forEach((n,i)=>b[i]+=n);
      }
    }
    const trunkAngle=Math.atan2(trunk.dot(ahead),trunk.y)*180/Math.PI;
    range('wholeBackDegrees',trunkAngle);
  }
  if(life?.id==='wipe'&&life.leg===1&&walking&&previousFeet){
    const feet=soles.map(pos);
    for(let j=0;j<2;j++){
      const a=feet[j],b=previousFeet[j];
      if(Math.abs(a.y-b.y)<.15&&a.y<12&&b.y<12)
        max('sideGroundStep',Math.hypot(a.x-b.x,a.z-b.z));
    }
  }
  previousFeet=soles.map(pos);
  const contact=mode==='wipe' && life?.id==='wipe' && life.t-life.stops[life.leg??0].at>=2 && life.t-life.stops[life.leg??0].at<=7.7;
  if(contact) {
    count('contactFrames'); range('palmsApart',R.distanceTo(L));
    if(lastRight)max('contactSpeed',R.distanceTo(lastRight)*60);
    range('rightPalmAboveTable',R.y-table.h); range('rightPalmGapToCloth',R.y-table.h-.725); range('leftPalmAboveTable',L.y-table.h);
    for(const [side,p] of [['r',R],['l',L]]) {
      const w=wrist(side); range(side+'Flex',w[0]);range(side+'Side',w[1]);
      const elbow=pos('lowerarm'+side), end=pos('palm'+side);
      for(let j=0;j<=12;j++) if(blocked(elbow.clone().lerp(end,j/12))){count('forearmHits');}
    }
    range('backDegrees',Math.atan2(trunk.dot(ahead),trunk.y)*180/Math.PI);
    for(const side of ['l','r']) {
      const knee=pos('upperleg'+side).sub(pos('lowerleg'+side)).angleTo(pos('foot'+side).sub(pos('lowerleg'+side)));
      range('kneeDegrees',180-knee*180/Math.PI);
    }
    if(!planted) planted=feet.map(p=>p.clone());
    for(let j=0;j<2;j++) {
      max('footDrift',feet[j].distanceTo(planted[j]));
      range('footRotationFromStanding',bone(soles[j]).getWorldQuaternion(q()).angleTo(flatFeet[j])*180/Math.PI);
    }
    {
      for(let j=0;j<mesh.geometry.attributes.position.count;j+=8){
        mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld);
        range('drawnHandAboveTable',vert.y-table.h);
        if(blocked(vert))count('drawnHandObstacleHits');
        if(vert.y<table.h-.5){const [a,b]=onTable(vert);if(Math.abs(a)<61&&Math.abs(b)<42)count('handTablePenetrations');}
        count('drawnVertices');
      }
      const cloth=avatar.root.getObjectByName('wipe-cloth');
      if(cloth) {
        const pq=bone('palmr').getWorldQuaternion(q()), inv=pq.clone().invert();
        let covered=0;
        for(const ids of digits) {
          let tip=null, far=-Infinity;
          for(const j of ids) {
            mesh.getVertexPosition(j,vert).applyMatrix4(mesh.matrixWorld);
            const along=vert.clone().sub(pos('palmr')).applyQuaternion(inv).y;
            if(along>far){far=along;tip=vert.clone();}
          }
          if(tip){const p=cloth.worldToLocal(tip);if(Math.abs(p.x)<=6&&Math.abs(p.z)<=8&&p.y>=-.5&&p.y<=5)covered++;}
        }
        count('tipFrames');if(covered===4)count('allTipsCovered');
      }
      if(cloth)for(const a of [-6,0,6])for(const b of [-8,0,8])if(blocked(cloth.localToWorld(v(a,0,b))))count('clothObstacleHits');
      for(const j of bodyVertices){
        outfit.getVertexPosition(j,vert).applyMatrix4(outfit.matrixWorld);
        const [a,b]=onTable(vert);
        if(chairs.some(i=>inChair(vert,i)))count('bodyChairHits');
        if(inTable(a,b,vert.y)&&vert.y<table.h-.5){
          count('bodyTableHits');
          const part=outfit.userData.parts.find(p=>j>=p.vertexStart&&j<p.vertexStart+p.vertexCount)?.name??'unknown';
          hitParts[part]=(hitParts[part]??0)+1;
        }
      }
    }
  } else planted=null;
  lastRight=contact?R.clone():null;
}
globalThis.window={addEventListener(){}};
globalThis.document={createElement:()=>({style:{}})};
const dt=1/60, timeline=[];
// Replay the pre-fix FPV heading rule when measuring the old revision.
const legacyHeading=process.argv.includes('--legacy-heading');
function run(stopAt=null, record=false) {
  let scene, p={...first.end}, yaw=first.yaw, bodyYaw=yaw, speed=0, stopped=false, frames=0, released=0, priorYaw=yaw, pocketAt=null;
  const stride=createStride();walked=0;walking=false;footing=null;
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,
    begin(id){if(id!=='wipe')return null;scene=structuredClone(s);scene.path=[];return scene;},stop(){}});
  if(!life.ask('wipe'))throw Error('Cannot start wipe');
  prior=null;planted=null;lastRight=null;
  for(let f=0;f<4200;f++){
    if(!stopped&&stopAt!==null&&f>=Math.round(stopAt*60)){
      if(scene.path?.length&&life.pose?.leg===1)count('sideStopCases');
      life.cancel();stopped=true;
    }
    const path=scene.path, from={...p};
    if(life.facing!=null)yaw+=Math.atan2(Math.sin(life.facing-yaw),Math.cos(life.facing-yaw))*(1-Math.exp(-dt*6));
    let routeYaw=null;
    if(path?.length&&!stopped&&!life.holding){
      const plan=steerRoute(p,path,{yaw,facing:bodyYaw,speed,maxSpeed:travelSpeed(speed,p,path,dt),
        dt,nav,preservePath:true,brakeAtEnd:false});
      yaw=plan.yaw;routeYaw=plan.bodyYaw;speed=plan.speed;
      p=consumeRoute(p,path,plan.distance);
    } else speed=0;
    life.tick(dt,true,!!path?.length&&!stopped);
    const pose=life.pose;
    if(!stopped&&record&&life.scene&&life.scene!=='wipe'&&pose?.id!=='wipe')break;
    if(pose&&pose.id!=='wipe')break;
    walking=Math.hypot(p.x-from.x,p.y-from.y)>0;
    bodyYaw=routeYaw??yaw;
    if(pose?.id==='wipe'&&pose.leg===1){
      if(legacyHeading){if(walking&&pose.weight>.99)bodyYaw=pose.yaw;}
      else yaw=bodyYaw=pose.yaw;
    }
    const steps=walking?stride.advance({x:p.x,y:p.y,fromX:from.x,fromY:from.y,yaw:bodyYaw,dt}):null;
    if(!steps)stride.reset();
    footing=null;walked+=Math.hypot(p.x-from.x,p.y-from.y);
    if(record){
      timeline.push({f,side:!!path?.length&&pose?.leg===1});
      const turn=Math.abs(Math.atan2(Math.sin(bodyYaw-priorYaw),Math.cos(bodyYaw-priorYaw)))*180/Math.PI;
      if(pose?.id==='wipe'&&pose.leg===1){
        max('sideTurnDegrees',turn);
        max('sideHeadingError',Math.abs(Math.atan2(Math.sin(bodyYaw-pose.yaw),Math.cos(bodyYaw-pose.yaw)))*180/Math.PI);
      }
      if(pose?.id==='wipe'&&pose.t>=s.lasts-.5&&pocketAt===null)pocketAt=f;
      if(pocketAt!==null&&(!pose||pose.weight<.99)){max('naturalWait',(f-pocketAt)/60);pocketAt=null;}
    }
    priorYaw=bodyYaw;
    if(record||stopped&&released<180){
      frame(p.x,p.y,bodyYaw,pose,stopped?'stop':'wipe',f);
      if(stopped)released++;
    }
    if(stopped&&!pose||!stopped&&!life.active&&!pose)break;
    frames++;
  }
  life.reset();
  return frames;
}
run(null,true);
const end=timeline.at(-1).f, side=timeline.filter(x=>x.side);
if(!side.length)throw Error('No side step observed');
const targets=Array.from({length:19},(_,i)=>Math.round(end*i/19));
targets.push(side[Math.floor(side.length/2)].f);
for(const f of targets){run(f/60,false);count('stopCases');}
counts.sideStopCases??=0;
for(const key of ['forearmHits','drawnHandObstacleHits','clothObstacleHits','handTablePenetrations','bodyTableHits','bodyChairHits','wholeTableHits','wholeObstacleHits','leftClothVertices','handInsideVertices','wholeForearmHits','wholeClothHits','wholeChairHits','wholeBodyHits']) counts[key]??=0;
const rounded = x=>+x.toFixed(2);
for(const r of Object.values(ranges)){r[0]=rounded(r[0]);r[1]=rounded(r[1]);}
for(const k of Object.keys(maxima))maxima[k]=rounded(maxima[k]);
console.log(JSON.stringify({ranges,maxima,counts,hitParts}));
