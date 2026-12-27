import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

test('the reading page stays below his eyes', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const nav=createNav(m,()=>m.furniture),a=station('read',m.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 let highest=-Infinity;
 for(let i=0;i<=480;i++){
  const time=i/60;
  avatar.update({x:a.seat.x,z:a.seat.y,yaw:a.yaw,seated:true,seatOffset:a.seat.seatOffset,
   visible:true,dt:1/60,life:{...a,id:'read',choreography:true,weight:1,t:time}});
  if(time<3||time>6.6)continue;
  const head=bone('head').getWorldPosition(new T.Vector3());
  for(const side of ['l','r']){
   const palm=bone('palm'+side).getWorldPosition(new T.Vector3());
   highest=Math.max(highest,palm.y-head.y);
  }
 }
 t.diagnostic('highest palm relative to head cm '+highest.toFixed(2));
 assert.ok(highest<-16,'page grip must stay below the face');
});
