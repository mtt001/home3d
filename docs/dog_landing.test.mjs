import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
import {sofaSeats,beginVisit,visitPose} from './dog_sofa.js';
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE,skip=!modulePath&&'no Three.js';
const T=modulePath&&await import(pathToFileURL(modulePath).href);
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const names=['front-near','front-far','rear-near','rear-far'];

// One jump down followed by a walk. `give` false hides the forepaws' touch, which leaves the plain pose.
function jumpDown(id,seat,hz,give){
  const dog=model.furniture.find(f=>f.id===id),dt=1/hz,{root,update}=makeDogRig(T,dog);
  const body=root.getObjectByName('body'),hips=names.map(n=>root.getObjectByName(n+'-hip'));
  const slot=sofaSeats(model.furniture.find(f=>f.id===seat),model.version)[0],from=slot.approach;
  const v=beginVisit(slot,from,()=>.7,false,null),origin={x:from.x,y:from.y},out=[];
  let p={...from,heading:v.landing,state:'stand',elevation:0,speed:0};
  const feed=()=>{
    root.position.set(p.x-origin.x,p.elevation||0,p.y-origin.y);root.rotation.y=-p.heading;root.userData.airborne=!!p.airborne;
    const feet=!give&&p.feet?{...p.feet,progress:Math.max(.6,p.feet.progress)}:p.feet;
    update(dt,{...p,feet,x:p.x-origin.x,y:p.y-origin.y,rigOrigin:origin});root.updateMatrixWorld(true);
  };
  for(let i=0;i<hz;i++)feed();
  for(let i=0;i<hz*40&&!['sleep','perch','watch'].includes(v.phase);i++){p=visitPose(v,dt,false,false);feed();}
  for(let i=0;i<hz*2;i++){p=visitPose(v,dt,false,false);feed();}
  v.leaving=true;
  for(let i=0,after=0;after<hz*1.2&&i<hz*8;i++){
    const next=visitPose(v,dt,false,false);
    if(next)p=next;
    else{after++;const s=after>hz*.1?45:0;
      p={...p,elevation:0,jump:null,feet:null,surface:null,steps:null,sofa:undefined,airborne:false,state:s?'walk':'stand',speed:s,
        x:p.x+Math.cos(p.heading)*s*dt,y:p.y+Math.sin(p.heading)*s*dt,phase:(p.phase||0)+s*dt/40};}
    feed();
    out.push({chest:body.localToWorld(new T.Vector3(.3*dog.h,.52*dog.h,0)).y,low:hips.map(h=>root.userData.lowest(h)),
      m:hips.map(h=>h.matrixWorld.elements.slice())});
  }
  return out;
}
for(const hz of [30,60])for(const id of ['狗-1','狗-2'])for(const seat of ['客廳-1','客廳-2'])
  test(`${id} lets the chest give on landing from ${seat} at ${hz} Hz, legs untouched`,{skip},()=>{
    const plain=jumpDown(id,seat,hz,false),soft=jumpDown(id,seat,hz,true);
    assert.equal(plain.length,soft.length);
    let deepest=0,span=0,step=0,leg=0,last=0;
    soft.forEach((f,i)=>{
      const d=plain[i].chest-f.chest;
      deepest=Math.max(deepest,d);if(d>.01)span++;step=Math.max(step,Math.abs(d-last));last=d;
      f.m.forEach((m,j)=>m.forEach((x,k)=>leg=Math.max(leg,Math.abs(x-plain[i].m[j][k]))));
    });
    assert.ok(deepest>2&&deepest<4.5,`chest gives ${deepest.toFixed(2)} cm`);
    assert.ok(span/hz<=.42,`gives for ${(span/hz).toFixed(2)} s`);
    assert.ok(step*hz<50,`chest moves ${(step*hz).toFixed(1)} cm/s`);
    assert.ok(leg<.01,`a leg moved ${leg}`);
    assert.ok(Math.abs(last)<1e-9,'ends on the plain pose');
  });
