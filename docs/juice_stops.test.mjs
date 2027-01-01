import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {juicePlan} from './kitchen_juice.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=path?await import(pathToFileURL(path).href):null;
test('5 banana clears the tap throughout washing',{skip:!T},()=>{
 const v=(x,y,z)=>new T.Vector3(x,y,z);
 const curve=new T.CatmullRomCurve3([v(0,8,25),v(0,17,24),v(0,22,17),v(0,21,9),v(0,20,9)]);
 const line=curve.getPoints(400);
 const fruitCurve=new T.CatmullRomCurve3([v(-1,0,0),v(1,-1,1),v(4,-.6,1.5),v(6,1,1)]);
 let worst=Infinity,at=0;
 for(let f=120;f<=372;f++){
  const t=f/60,p=juicePlan(t).fruit;
  for(const q of fruitCurve.getPoints(24)){
   q.add(v(p[0],p[1]+3,p[2]-2));
   const d=Math.min(...line.map(a=>a.distanceTo(q)))-1.45-1.15;
   if(d<worst){worst=d;at=t;}
  }
 }
 console.log('5 tap clearance cm',worst.toFixed(2),'at',at.toFixed(2));
 assert.ok(worst>=.5);
});
test('6 stopping the blender does not jump or leave it suspended',{skip:!T},async()=>{
 const {setup,stopFrames}=await import('../tools/stop_motion_fixture.mjs');
 const rig=await setup('juice'),{s,step,fadeOut}=rig;
 let worst=0,at=0;
 for(const t of (process.env.STOP_GRID?Array.from({length:520},(_,i)=>(i+1)/10):[19.4,39.7])){
  let prev;
  const base={...s,id:'juice',choreography:true,t,weight:1};
  for(let f=12;f>=0;f--)prev=step({...base,t:t-f/60});
  for(const pose of stopFrames(base,1.2,fadeOut)){
   const next=step(Object.assign(base,pose)),d=Math.max(...next.map((p,i)=>p.distanceTo(prev[i])));
   if(d>worst){worst=d;at=t;}
   if(pose.stow>=1.2){
    const blender=rig.avatar.root.getObjectByName('life-juice-blender');
    assert.ok(blender.position.distanceTo(rig.v(-31,40,25.3))<.1,'blender must be on its mount');
   }prev=next;
  }
 }
 console.log('6 maximum hand step cm',worst.toFixed(2),'stop',at);
 assert.ok(worst<=8);
});
test('7 the fruit dish clears the beaker on the stopped return',{skip:!T},async()=>{
 const {setup,stopFrames}=await import('../tools/stop_motion_fixture.mjs');
 const {s,step,avatar,fadeOut}=await setup('juice');
 let worst=Infinity,at;
 for(const t of (process.env.STOP_GRID?Array.from({length:150},(_,i)=>(i+1)/10):[3.5,8,10,11,12,13,14,16,19,22,30,38,40,42,44])){
  const base={...s,id:'juice',choreography:true,t,weight:1};
  step(base);
  for(const pose of stopFrames(base,1.2,fadeOut)){
   step(Object.assign(base,pose));
   const fruit=avatar.root.getObjectByName('life-juice-fruit-bowl');
   const beaker=avatar.root.getObjectByName('life-juice-beaker');
   if(!fruit||!beaker)throw Error('juice props not mounted');
   const a=fruit.position;
   for(const [name,r,h] of [['beaker',3.6,16],['milk',3.3,12],['glass',3.1,10]]){
    const b=avatar.root.getObjectByName('life-juice-'+name).position;
    const vertical=Math.max(b.y-(a.y+6),a.y-2-(b.y+h));
    const horizontal=Math.hypot(a.x-b.x,a.z-b.z)-7-r;
    const clear=Math.max(horizontal,vertical);
    if(clear<worst){worst=clear;at=[t,pose.stow,name];}
   }
  }
 }
 console.log('7 dish clearance cm',worst.toFixed(2),at);
 assert.ok(worst>=0);
});
