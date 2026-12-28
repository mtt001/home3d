import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';

test('the thumb opposes the fingers beside the grinder switch', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 for(let i=0;i<=660;i++){
  const time=i/60;
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,
   life:{...spot,id:'brew',choreography:true,t:time,weight:Math.min(1,time*1.6)}});
 }
 const palm=bone('palmr'), q=palm.getWorldQuaternion(new T.Quaternion()).invert();
 const thumb=bone('thumb2r').getWorldPosition(new T.Vector3())
  .sub(palm.getWorldPosition(new T.Vector3())).applyQuaternion(q);
 t.diagnostic('thumb opposition in palm frame cm '+thumb.toArray().map(x=>x.toFixed(2)));
 assert.ok(thumb.z < -2, 'thumb must wrap around the switch rather than lie flat');
});
