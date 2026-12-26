import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bedPlace } from './life_night.js';
import { makeDogRig } from './dog_rig.js';
import { beginBedVisit, beginVisit, sofaSeats, visitPose } from './dog_sofa.js';

const modulePath = process.env.HOME3D_THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';
const T = modulePath && await import(pathToFileURL(modulePath));
const { GLTFLoader } = modulePath ? await import(pathToFileURL(modulePath.replace('build/three.module.js','examples/jsm/loaders/GLTFLoader.js'))) : {};
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const bed = model.furniture.find(f => f.category === 'daybed');
const boxDepth = (x,y,z,cx,cy,cz,w,h,d) => Math.min(w/2-Math.abs(x-cx),h/2-Math.abs(y-cy),d/2-Math.abs(z-cz));
function sculptPart(o,root) {
  for(let a=o;a&&a!==root;a=a.parent) {
    if(a.name.startsWith('sculpt-')) return a.name.slice(7);
  }
  return '';
}

async function rigFor(index) {
  const rig = makeDogRig(T, model.furniture.find(f => f.id === '狗-'+(index+1)));
  const bytes = readFileSync(new URL('./assets/dogs/'+(index?'sara':'maji')+'-sculpt-v4.glb', import.meta.url));
  const gltf = await new Promise((resolve,reject) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',resolve,reject));
  rig.root.userData.mountSculpt(gltf);
  assert.ok(rig.root.userData.sculpt);
  return rig;
}
function measure(rig) {
  rig.root.updateMatrixWorld(true);
  const c=Math.cos(bed.angle||0), s=Math.sin(bed.angle||0), p=new T.Vector3();
  const result={vertices:0,backrest:0,depth:0,towel:0,outside:0,nonTailOutside:0,wallMin:Infinity};
  rig.root.traverse(o=>{
    if(!o.isMesh||!o.layers.test(rig.root.layers)) return;
    const part=sculptPart(o,rig.root);
    if(!part||part==='harness')return;
    const a=o.geometry.attributes.position;
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
      const x=c*(p.x-bed.x)+s*(p.z-bed.y), z=-s*(p.x-bed.x)+c*(p.z-bed.y), y=p.y-(bed.elev||0);
      result.vertices++;
      const d=boxDepth(x,y,z,bed.w/2-6,40,0,12,40,bed.d);
      if(d>0){result.backrest++;result.depth=Math.max(result.depth,d);}
      if(boxDepth(x,y,z,30,45,28,10,4,28)>0) result.towel++;
      if(Math.abs(x)>bed.w/2||Math.abs(z)>bed.d/2) {
        result.outside++;
        if(part!=='tail')result.nonTailOutside++;
      }
      for(const w of model.walls){
        if(p.y<0||p.y>w.h)continue;
        const dx=w.x1-w.x0,dz=w.y1-w.y0;
        const t=Math.max(0,Math.min(1,((p.x-w.x0)*dx+(p.z-w.y0)*dz)/(dx*dx+dz*dz||1)));
        result.wallMin=Math.min(result.wallMin,Math.hypot(p.x-w.x0-t*dx,p.z-w.y0-t*dz)-w.t/2);
      }
    }
  });
  return result;
}
function support(rig) {
  rig.root.updateMatrixWorld(true);
  const inv=rig.root.matrixWorld.clone().invert(), p=new T.Vector3(), q=new T.Vector3();
  const c=Math.cos(bed.angle||0),s=Math.sin(bed.angle||0), groups={};
  function roundedTop(x,z,cx,cz,w,d,r,top) {
    const dx=Math.max(0,Math.abs(x-cx)-(w/2-r));
    const dz=Math.max(0,Math.abs(z-cz)-(d/2-r));
    const q=r*r-dx*dx-dz*dz;
    return q>=0?top-r+Math.sqrt(q):null;
  }
  rig.root.traverse(o=>{
    if(!o.isMesh||!o.layers.test(rig.root.layers))return;
    const part=sculptPart(o,rig.root);
    if(!part||part==='harness'||part==='head')return;
    const a=o.geometry.attributes.position;
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
      q.copy(p).applyMatrix4(inv);
      const key=part==='body'?(q.x>=0?'chest':'rear'):part;
      const x=c*(p.x-bed.x)+s*(p.z-bed.y),z=-s*(p.x-bed.x)+c*(p.z-bed.y);
      (groups[key]??=[]).push({x,z,y:p.y-(bed.elev||0)});
    }
  });
  const result={};
  for(const [key,points] of Object.entries(groups)){
    const min=Math.min(...points.map(p=>p.y)), max=Math.max(...points.map(p=>p.y));
    const low=points.filter(p=>p.y<=min+Math.max(1,Math.min(3,(max-min)*.2)));
    let inside=0,contact=0,minGap=Infinity;
    for(const p of low){
      let top=roundedTop(p.x,p.z,0,0,bed.w-4,bed.d-4,4,36);
      for(const [x,z,w,d] of [[-8,-40,70,60],[6,25,60,55],[-14,59,50,12],[10,-84,52,22]]) {
        const h=roundedTop(p.x,p.z,x,z,Math.min(w,82),Math.min(d,191/3),3,38+(9+z%3)/2);
        if(h!==null)top=Math.max(top??-Infinity,h);
      }
      if(top===null)continue;
      inside++;const gap=p.y-top;minGap=Math.min(minGap,gap);
      if(gap>=-2.5&&gap<=4)contact++;
    }
    result[key]={low:low.length,inside,contact,minGap:Number.isFinite(minGap)?+minGap.toFixed(2):null};
  }
  return result;
}
for (const index of [0,1]) test('daybed sculpt clearance and support dog '+index, {skip}, async()=>{
  const rig=await rigFor(index), place=bedPlace(bed,index);
  rig.root.position.set(place.seat.x,place.height,place.seat.y);
  for(let n=0;n<60;n++)
    rig.update(1/30,{x:place.seat.x,y:place.seat.y,heading:place.facing,state:'down',loaf:place.loaf});
  const rest=measure(rig);
  console.log('REST',index,JSON.stringify(rest));
  const supported=support(rig);
  console.log('SUPPORT',index,JSON.stringify(supported));
  // Recreate the previous bed-local x=27 anchor with the same posed sculpt.
  const angle=bed.angle||0, ex=place.seat.x-bed.x, ez=place.seat.y-bed.y;
  const dx=27-(Math.cos(angle)*ex+Math.sin(angle)*ez);
  const dz=(index?-27:-73)-(Math.cos(angle)*ez-Math.sin(angle)*ex);
  rig.root.position.x+=dx*Math.cos(angle)-dz*Math.sin(angle);
  rig.root.position.z+=dx*Math.sin(angle)+dz*Math.cos(angle);
  if(index)rig.root.position.y=40;
  if(index)for(let n=0;n<60;n++)rig.update(1/30,{heading:place.facing+Math.PI,state:'down'});
  const before=measure(rig);
  console.log('BASELINE',index,JSON.stringify(before));
  rig.root.position.set(place.seat.x,place.height,place.seat.y);
  if(index)for(let n=0;n<60;n++)rig.update(1/30,{heading:place.facing,state:'down'});
  assert.ok(before.backrest>0,'previous anchor intersects backrest');
  assert.ok(rest.vertices>1000);
  assert.equal(rest.backrest,0,'resting sculpt intersects backrest');
  assert.equal(rest.towel,0,'resting sculpt intersects towel');
  assert.equal(rest.nonTailOutside,0,'resting body beyond mattress footprint');
  assert.ok(rest.wallMin>=0,'resting sculpt intersects wall');
  for(const [part,stat] of Object.entries(supported)){
    if(part==='tail')continue;
    assert.ok(stat.inside/stat.low>=.95,part+' lacks flat surface beneath its lower vertices');
    if(/^(front|rear)-/.test(part))assert.ok(stat.contact>0,part+' has no near-surface paw contact');
  }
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

// Daytime sofa requests use sofaSeats rather than the overnight anchors.
// Exercise both daytime daybed slots with either dog.
for(const index of [0,1]) test('daytime daybed support dog '+index,{skip},async()=>{
  const rig=await rigFor(index);
  const slots=sofaSeats(bed,model.version);
  assert.equal(slots.length,2);
  for(const slot of slots){
    const visit=beginVisit(slot,slot.approach,()=>.8,null,null);
    let pose;
    for(let n=0;n<500;n++){
      pose=visitPose(visit,1/30,false,null);
      if(pose?.sofa==='sleep')break;
    }
    assert.equal(pose?.sofa,'sleep');
    rig.root.position.set(pose.x,pose.elevation,pose.y);
    for(let n=0;n<60;n++)rig.update(1/30,pose);
    const clearance=measure(rig), parts=support(rig);
    console.log('DAY',index,slot.key,JSON.stringify({clearance,parts}));
    assert.equal(clearance.backrest,0);
    assert.ok(clearance.wallMin>=0);
    for(const [part,stat] of Object.entries(parts)){
      if(part==='tail')continue;
      assert.ok(stat.inside/stat.low>=.95,part+' lacks mattress support');
    }
  }
});
