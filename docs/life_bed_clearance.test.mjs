import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bedPlace } from './life_night.js';
import { makeDogRig } from './dog_rig.js';
import { beginBedVisit, visitPose } from './dog_sofa.js';

const modulePath = process.env.HOME3D_THREE_MODULE;
const T = await import(pathToFileURL(modulePath));
const { GLTFLoader } = await import(pathToFileURL(modulePath.replace('build/three.module.js','examples/jsm/loaders/GLTFLoader.js')));
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const bed = model.furniture.find(f => f.category === 'daybed');
const boxDepth = (x,y,z,cx,cy,cz,w,h,d) => Math.min(w/2-Math.abs(x-cx),h/2-Math.abs(y-cy),d/2-Math.abs(z-cz));

async function rigFor(index) {
  const rig = makeDogRig(T, model.furniture.find(f => f.id === '狗-'+(index+1)));
  const bytes = readFileSync(new URL('./assets/dogs/'+(index?'sara':'maji')+'-sculpt-v3.glb', import.meta.url));
  const gltf = await new Promise((resolve,reject) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',resolve,reject));
  rig.root.userData.mountSculpt(gltf);
  assert.ok(rig.root.userData.sculpt);
  return rig;
}
function measure(rig) {
  rig.root.updateMatrixWorld(true);
  const c=Math.cos(bed.angle||0), s=Math.sin(bed.angle||0), p=new T.Vector3();
  const result={vertices:0,backrest:0,depth:0,towel:0,outside:0};
  rig.root.traverse(o=>{
    if(!o.isMesh||!o.userData.isDog||!o.layers.test(rig.root.layers)) return;
    const a=o.geometry.attributes.position;
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
      const x=c*(p.x-bed.x)+s*(p.z-bed.y), z=-s*(p.x-bed.x)+c*(p.z-bed.y), y=p.y-(bed.elev||0);
      result.vertices++;
      const d=boxDepth(x,y,z,bed.w/2-6,40,0,12,40,bed.d);
      if(d>0){result.backrest++;result.depth=Math.max(result.depth,d);}
      if(boxDepth(x,y,z,30,45,28,10,4,28)>0) result.towel++;
      if(Math.abs(x)>bed.w/2||Math.abs(z)>bed.d/2) result.outside++;
    }
  });
  return result;
}
for (const index of [0,1]) test('daybed sculpt clearance and support dog '+index, async()=>{
  const rig=await rigFor(index), place=bedPlace(bed,index);
  rig.root.position.set(place.seat.x,place.height,place.seat.y);
  rig.update(0,{x:place.seat.x,y:place.seat.y,heading:place.facing,state:'down',loaf:place.loaf});
  const rest=measure(rig);
  console.log('REST',index,JSON.stringify(rest));
  // Recreate the previous bed-local x=27 anchor with the same posed sculpt.
  const offset=index?8:62, angle=bed.angle||0;
  rig.root.position.x+=offset*Math.cos(angle);
  rig.root.position.z+=offset*Math.sin(angle);
  const before=measure(rig);
  console.log('BASELINE',index,JSON.stringify(before));
  rig.root.position.set(place.seat.x,place.height,place.seat.y);
  assert.ok(before.backrest>0,'previous anchor intersects backrest');
  assert.ok(rest.vertices>1000);
  assert.equal(rest.backrest,0,'resting sculpt intersects backrest');
  assert.equal(rest.towel,0,'resting sculpt intersects towel');
  assert.equal(rest.outside,0,'resting sculpt beyond mattress footprint');
  const visit=beginBedVisit(place,place.takeoff,{key:'bed:'+index});
  let last=null,maxStep=0,maxBackrest=0,phases=new Set();
  function sample(pose,n) {
    if(n%4!==0)return;
    rig.root.position.set(pose.x,pose.elevation,pose.y);
    rig.update(1/30,pose);
    maxBackrest=Math.max(maxBackrest,measure(rig).backrest);
  }
  for(let n=0;n<500;n++){
    const pose=visitPose(visit,1/30,false,null);
    assert.ok(pose);
    sample(pose,n);
    phases.add(pose.sofa);
    if(last)maxStep=Math.max(maxStep,Math.hypot(pose.x-last.x,pose.y-last.y,pose.elevation-last.elevation));
    last=pose;
    if(pose.sofa==='sleep') break;
  }
  assert.ok(phases.has('jump')&&phases.has('sleep'), 'jump reaches sleep');
  visit.leaving=true;
  let dropped=false;
  for(let n=0;n<500;n++){
    const pose=visitPose(visit,1/30,false,null);
    if(!pose){dropped=true;break;}
    sample(pose,n);
    phases.add(pose.sofa);
    if(last)maxStep=Math.max(maxStep,Math.hypot(pose.x-last.x,pose.y-last.y,pose.elevation-last.elevation));
    last=pose;
  }
  console.log('MOTION',index,JSON.stringify({maxStep,maxBackrest,phases:[...phases],dropped}));
  assert.ok(phases.has('downhill')&&dropped,'descent completes');
  assert.ok(maxStep<18,'continuous motion');
  assert.equal(maxBackrest,0,'sampled ascent and descent clear the backrest');
});
