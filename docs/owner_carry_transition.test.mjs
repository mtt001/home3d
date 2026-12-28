import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createCarry,IDS} from './dog_carry.js';
import {makeDogBrain} from './dog_brain.js';
import {makeDogRig} from './dog_rig.js';
import {seatPose} from './fpv_seats.js';
import {createAvatar} from './avatar_rig.js';
import {fileURLToPath} from 'node:url';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('carry elbows follow the body at different room positions and headings', {skip},async()=>{
 const {avatar:fixture,THREE:T}=await load(),m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));

 for(const heading of [0,1.2,-2]){
 let reference;
 for(const [cx,cy] of [[795,275],[323,-66],[-105,-66]]){
  const avatar=createAvatar({THREE:T,scene:new T.Scene()});
  const fetch0=globalThis.fetch;
  globalThis.fetch=async(r,...args)=>{const u=typeof r==='string'?r:r.url;
   return u.startsWith('file:')?new Response(readFileSync(fileURLToPath(u))):fetch0(r,...args)};
  try{await avatar.load()}finally{globalThis.fetch=fetch0}
  const bones={};avatar.root.traverse(b=>{if(b.isBone)bones[b.name.toLowerCase()]??=b});
  const room=structuredClone(m),brain=makeDogBrain(room,room.furniture),groups=new Map(IDS.map(id=>[id,makeDogRig(T,{id}).root]));
  const d=brain.poses.find(p=>p.id===IDS[0]),owner={x:d.x+45*Math.cos(heading),y:d.y+35*Math.sin(heading),yaw:heading};
  let play=null;
  const fpv={active:true,avatarRoot:avatar.root,playOwner:owner,walkPath:null,setPlayActor(x){play=x?.gesture},
   placeOwner(p){Object.assign(owner,p);return true},walkOwner(p){Object.assign(owner,p);return()=>{}},releaseOwner(){}};
  const c=createCarry({T,fpv,brain:()=>brain,groups,cx,cy,free:()=>true});
  assert.equal(c.start(IDS[0]),null);
  for(let f=0;f<250;f++){
   brain.update(1/60);c.tick(1/60);
   avatar.update({visible:true,dt:1/60,x:owner.x-cx,z:owner.y-cy,yaw:owner.yaw,play,cx,cy});
   avatar.root.updateMatrixWorld(true);c.render();
  }
  assert.equal(c.phase,'held');
  const pos=n=>bones[n].getWorldPosition(new T.Vector3());
  const distances=['l','r'].map(s=>pos('lowerarm'+s).distanceTo(pos('upperarm'+s)));
  // Bone lengths alone cannot detect a swivel. Compare elbow distance to the shoulder midpoint.
  const mid=pos('upperarml').lerp(pos('upperarmr'),.5);
  const shape=['l','r'].flatMap(s=>['lowerarm','palm'].map(n=>pos(n+s).distanceTo(mid)));
  if(!reference)reference=shape;
  console.log({cx,cy,heading,shape});
  shape.forEach((v,i)=>assert.ok(Math.abs(v-reference[i])<.5,JSON.stringify({cx,cy,heading,shape,reference,distances})));
 }
 }
});

test('hands ease through sofa sit and stand with a dog', {skip},async()=>{
 const {avatar,THREE:T}=await load(),m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const bones={};avatar.root.traverse(b=>{if(b.isBone)bones[b.name.toLowerCase()]??=b});
 for(const id of IDS){
  const room=structuredClone(m),brain=makeDogBrain(room,room.furniture),groups=new Map(IDS.map(d=>[d,makeDogRig(T,{id:d}).root]));
  const d=brain.poses.find(p=>p.id===id),owner={x:d.x+45,y:d.y+35,yaw:0};
  let play=null,seat=null,settle=0,approach=null;
  const fpv={active:true,avatarRoot:avatar.root,playOwner:owner,walkPath:null,
   get seated(){return !!seat},get ownerSettling(){return settle>0},
   setPlayActor(x){play=x?.gesture},placeOwner(p){Object.assign(owner,p);return true},
   walkOwner(p){Object.assign(owner,p);return()=>{}},
   sitAt(s){approach={to:seatPose(s),from:{...owner},t:0};return true},
   releaseOwner(){if(seat){owner.x=seat.x+6.5*Math.sin(seat.yaw);owner.y=seat.y-6.5*Math.cos(seat.yaw);seat=null;settle=1}}};
  const c=createCarry({T,fpv,brain:()=>brain,groups,cx:0,cy:0,free:()=>true,
   sofa:()=>m.furniture.find(f=>f.category==='daybed')});
  assert.equal(c.start(id),null);
  let prev=null,sit=0,stand=0,peaks=[];
  for(let f=0;f<850;f++){
   if(f===260)assert.equal(c.sit(),null);
   if(f===520)assert.equal(c.down(),null);
   if(approach){
    const u=Math.min(1,++approach.t/100),k=u*u*(3-2*u),{from,to}=approach;
    owner.x=from.x+(to.x-from.x)*k;owner.y=from.y+(to.y-from.y)*k;
    owner.yaw=from.yaw+Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw))*k;
    if(u===1){seat=to;approach=null;}
   }
   settle=Math.max(0,settle-1/60);brain.update(1/60);c.tick(1/60);
   avatar.update({visible:true,dt:1/60,x:owner.x,z:owner.y,yaw:owner.yaw,play,seated:!!seat,seatOffset:seat?.seatOffset});
   avatar.root.updateMatrixWorld(true);c.render();
   const now=['palml','palmr'].map(n=>bones[n].getWorldPosition(new T.Vector3()));
   if(prev){const step=Math.max(...now.map((p,i)=>p.distanceTo(prev[i])));
    if(f>=360&&f<400&&step>sit){sit=step;peaks[0]=f;}
    if(f>=520&&f<560&&step>stand){stand=step;peaks[1]=f;}}
   prev=now;
  }
  console.log({id,sit,stand,peaks});
  assert.ok(sit<=8.5&&stand<=5.7,JSON.stringify({id,sit,stand}));
 }
});

test('putting down just after sitting keeps wrists continuous', {skip},async()=>{
 const {avatar,THREE:T}=await load(),m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const bones={};avatar.root.traverse(b=>{if(b.isBone)bones[b.name.toLowerCase()]??=b});
 for(const id of IDS){
  const room=structuredClone(m),brain=makeDogBrain(room,room.furniture),groups=new Map(IDS.map(d=>[d,makeDogRig(T,{id:d}).root]));
  const d=brain.poses.find(p=>p.id===id),owner={x:d.x+45,y:d.y+35,yaw:0};
  let play=null,seat=null,settle=0,approach=null;
  const fpv={active:true,avatarRoot:avatar.root,playOwner:owner,walkPath:null,
   get seated(){return !!seat},get ownerSettling(){return settle>0},
   setPlayActor(x){play=x?.gesture},placeOwner(p){Object.assign(owner,p);return true},
   walkOwner(p){Object.assign(owner,p);return()=>{}},
   sitAt(s){approach={to:seatPose(s),from:{...owner},t:0};return true},
   releaseOwner(){if(seat){owner.x=seat.x+6.5*Math.sin(seat.yaw);owner.y=seat.y-6.5*Math.cos(seat.yaw);seat=null;settle=1}}};
  const c=createCarry({T,fpv,brain:()=>brain,groups,cx:0,cy:0,free:()=>true,
   sofa:()=>m.furniture.find(f=>f.category==='daybed')});
  assert.equal(c.start(id),null);
  let prev=null,sit=0,stand=0,peaks=[],requested=false;
  for(let f=0;f<850;f++){
   if(f===260)assert.equal(c.sit(),null);
   if(seat&&!requested){requested=true;assert.equal(c.down(),null);}
   if(approach){
    const u=Math.min(1,++approach.t/100),k=u*u*(3-2*u),{from,to}=approach;
    owner.x=from.x+(to.x-from.x)*k;owner.y=from.y+(to.y-from.y)*k;
    owner.yaw=from.yaw+Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw))*k;
    if(u===1){seat=to;approach=null;}
   }
   settle=Math.max(0,settle-1/60);brain.update(1/60);c.tick(1/60);
   avatar.update({visible:true,dt:1/60,x:owner.x,z:owner.y,yaw:owner.yaw,play,seated:!!seat,seatOffset:seat?.seatOffset});
   avatar.root.updateMatrixWorld(true);c.render();
   const now=['palml','palmr'].map(n=>bones[n].getWorldPosition(new T.Vector3()));
   if(prev){const step=Math.max(...now.map((p,i)=>p.distanceTo(prev[i])));
    if(f>=360&&f<400&&step>sit){sit=step;peaks[0]=f;}
    if(requested&&step>stand){stand=step;peaks[1]=f;}}
   prev=now;
  }
  console.log({id,sit,stand,peaks});
  assert.ok(requested&&sit<=8.5&&stand<=8,JSON.stringify({id,sit,stand}));
 }
});
