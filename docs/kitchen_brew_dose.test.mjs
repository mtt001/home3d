import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {sculptedHands} from '../tools/hands_fixture.mjs';
import {station,fadeOut} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {BREW_STOW as STOW} from './life_brew_schedule.js';

const skip=!(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};

// Runs the brew up to `until` seconds, then, if `stop` is set, tells him to stop; 60 fps.
async function brew(see,until,stop){
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load(),hands=await sculptedHands(T,avatar.root);
 const life={...spot,id:'brew',choreography:true};
 let first=true;
 const frame=()=>{
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life});
  hands.update(life,1/60,first);first=false;
  see({avatar,life,T,hands,bone});
 };
 for(let i=0;i<30;i++)avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life:null});
 for(let i=0;i<=Math.round(until*60);i++){life.t=i/60;life.weight=Math.min(1,life.t*1.6);frame();}
 if(!stop)return;
 for(life.stow=0;life.stow<STOW;){life.stow=Math.min(STOW,life.stow+1/60);frame();}
 const rate=fadeOut(life);
 for(let k=1-rate/60;k>0;k-=rate/60){life.weight=ease(k);frame();}
}

test('the dose cup is in his fingers all the while he carries and tips it',{skip},async t=>{
 const worst={gap:-9,depth:0,thumb:-9,fingers:-9};
 let v,n,groups,frames=0;
 await brew(({avatar,life,T,hands})=>{
  // From the moment the cup leaves the grinder until it stands there again.
  if(life.t<13||life.t>19||Math.round(life.t*60)%6)return;
  const mesh=hands.mesh;
  if(!v){
   v=new T.Vector3();n=mesh.geometry.attributes.position.count/2;
   const skin=mesh.geometry.attributes.skinIndex;
   groups=Array.from({length:n},(_,i)=>{const name=mesh.skeleton.bones[skin.getX(n+i)].name;return name.includes('thumb')?'thumb':name.includes('fseg')?name.split('-')[2]:'palm';});
  }
  avatar.root.updateMatrixWorld(true);mesh.updateWorldMatrix(true,false);
  const cup=avatar.root.getObjectByName('life-brew-dose'),centre=cup.getWorldPosition(new T.Vector3()),inverse=cup.getWorldQuaternion(new T.Quaternion()).invert();
  const near={};
  let depth=0;
  for(let i=0;i<n;i++){
   mesh.localToWorld(mesh.getVertexPosition(n+i,v)).sub(centre).applyQuaternion(inverse);
   // The cup: 5 cm tall, radius 1.9 at its base and 2.2 at its mouth.
   const out=Math.hypot(v.x,v.z)-(1.9+.3*(Math.max(-2.5,Math.min(2.5,v.y))+2.5)/5),past=Math.abs(v.y)-2.5;
   const gap=out>0||past>0?Math.hypot(Math.max(out,0),Math.max(past,0)):Math.max(out,past);
   depth=Math.max(depth,-gap);
   near[groups[i]]=Math.min(near[groups[i]]??9,gap);
  }
  frames++;
  const fingers=['0','1','2','3'].map(k=>near[k]).sort((a,b)=>a-b);
  worst.gap=Math.max(worst.gap,Math.min(...Object.values(near)));
  worst.depth=Math.max(worst.depth,depth);
  worst.thumb=Math.max(worst.thumb,near.thumb);
  worst.fingers=Math.max(worst.fingers,fingers[1]);
 },19);
 t.diagnostic(frames+' frames: '+JSON.stringify(Object.fromEntries(Object.entries(worst).map(([k,x])=>[k,+x.toFixed(2)]))));
 assert.ok(frames>55);
 assert.ok(worst.gap<=.5,'the cup hangs clear of his hand');
 assert.ok(worst.thumb<=.5&&worst.fingers<=.5,'the thumb and two fingers hold it');
 assert.ok(worst.depth<=.6,'a finger is through the cup');
});

// How far the left hand is bent off the line of its forearm, and how far the elbow climbs again.
function leaving(from){
 const m={bend:0,rise:0};
 let low=Infinity;
 m.see=({avatar,life,T,bone})=>{
  if(!from(life))return;
  const palm=avatar.root.getObjectByName('PalmL'),elbow=bone('lowerarml').getWorldPosition(new T.Vector3());
  const fingers=new T.Vector3(0,1,0).applyQuaternion(palm.getWorldQuaternion(new T.Quaternion()));
  m.bend=Math.max(m.bend,fingers.angleTo(palm.getWorldPosition(new T.Vector3()).sub(elbow))*180/Math.PI);
  low=Math.min(low,elbow.y);m.rise=Math.max(m.rise,elbow.y-low);
 };
 return m;
}

test('his left hand leaves the lid on its jar along the forearm, the elbow coming down',{skip},async t=>{
 const whole=leaving(life=>life.t>=12&&life.t<=12.6),stopped=leaving(life=>life.stow>=2.1);
 // Then he takes the cup, within the range of a working wrist.
 const taking=leaving(life=>life.t>12.6&&life.t<=13.2);
 await brew(o=>{whole.see(o);taking.see(o);},13.2);
 await brew(stopped.see,7,true);
 for(const [name,m] of [['whole',whole],['stopped at 7 s',stopped]]){
  t.diagnostic(name+': wrist bend '+m.bend.toFixed(1)+' deg, elbow up again '+m.rise.toFixed(2)+' cm');
  assert.ok(m.bend<=32,name+': the wrist folds '+m.bend.toFixed(0)+' degrees');
  assert.ok(m.rise<=5,name+': the elbow goes up '+m.rise.toFixed(1)+' cm');
 }
 t.diagnostic('taking the cup: wrist bend '+taking.bend.toFixed(1)+' deg');
 assert.ok(taking.bend<=60,'the wrist folds as he takes the cup');
});
