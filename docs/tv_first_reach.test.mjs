import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

// Review 12/28: on the first frame of watching TV a hand jumped 11.7 cm on the page (6.6 in this fixture).
test('his hands move on from the lap to the remote without a jump',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture),{avatar,THREE:T}=await load();
  const spot=station('tv',model.furniture,nav,nav.spawn());
  const at={visible:true,dt:1/60,x:spot.seat.x??spot.end.x,z:spot.seat.y??spot.end.y,yaw:spot.yaw,seated:true,seatOffset:spot.seat.seatOffset};
  const palms=['L','R'].map(s=>{let b;avatar.root.traverse(o=>{if(o.isBone&&o.name==='Palm'+s)b=o;});return b;});
  const where=()=>palms.map(b=>b.getWorldPosition(new T.Vector3()));
  for(let i=0;i<240;i++)avatar.update({...at,life:null});
  let last=where(),most=0,when=0;
  for(let i=0;i<150;i++){
    avatar.update({...at,life:{...spot,id:'tv',t:i/60,weight:Math.min(1,i/60),choreography:true}});
    const now=where();
    now.forEach((p,k)=>{const d=p.distanceTo(last[k]);if(d>most){most=d;when=i;}});last=now;
  }
  assert.ok(most<4,`${most.toFixed(1)} cm in frame ${when}`);
});
