import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

test('the cup elbow stays outside the torso during the rinse', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const nav=createNav(m,()=>m.furniture),a=station('brush',m.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 let front=Infinity;
 for(let i=0;i<=750;i++){
  const time=i/60;
  avatar.update({x:a.end.x,z:a.end.y,yaw:a.yaw,visible:true,dt:1/60,
   life:{...a,id:'brush',choreography:true,t:time,weight:Math.min(1,time*1.6)}});
  if(time<10.9||time>12.1)continue;
  const torso=bone('torso'), inv=torso.matrixWorld.clone().invert(),scale=torso.getWorldScale(new T.Vector3());
  const elbow=bone('lowerarml').getWorldPosition(new T.Vector3()).applyMatrix4(inv).multiply(scale);
  front=Math.min(front,elbow.z);
 }
 t.diagnostic('minimum cup elbow forward of torso cm '+front.toFixed(2));
 assert.ok(front>-5,'cup elbow must not go behind the back');
});
