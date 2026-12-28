import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';

test('elbows stay beside the body when setting down the filter', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 let lateral=0;
 for(let i=0;i<=2040;i++){
  const time=i/60;
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,
   life:{...spot,id:'brew',choreography:true,t:time,weight:Math.min(1,time*1.6)}});
  if(time<32.7||time>33.5)continue;
  const torso=bone('torso'), inv=torso.matrixWorld.clone().invert(), scale=torso.getWorldScale(new T.Vector3());
  for(const side of ['l','r']){
   const elbow=bone('lowerarm'+side).getWorldPosition(new T.Vector3()).applyMatrix4(inv).multiply(scale);
   lateral=Math.max(lateral,Math.abs(elbow.x));
  }
 }
 t.diagnostic('maximum lateral elbow cm '+lateral.toFixed(2));
 assert.ok(lateral<31,'elbow should descend beside the body');
});
