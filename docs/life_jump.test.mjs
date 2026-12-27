// Drawn-bone continuity at the handoff from unpegging to folding.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {houseStation} from './life_house.js';
import {createNav} from './fpv_nav.js';

test('hands travel from the last unpegging pose into folding', {
  skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async()=>{
  const {avatar,bone,THREE:T}=await load();
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(M,()=>M.furniture);
  const station=houseStation('takein',M.furniture,nav,{x:700,y:300});
  const life={...station,id:'takein',choreography:true,weight:1};
  const frame={visible:true,dt:1/60,x:0,z:0,yaw:0,life};
  const sample=()=>{
    avatar.root.updateWorldMatrix(true,true);
    return ['palml','palmr'].map(n=>bone(n).getWorldPosition(new T.Vector3()));
  };
  avatar.update(frame);
  await new Promise(r=>setTimeout(r,40));
  life.leg=2;life.t=station.stops[3].at-1/60;
  avatar.update(frame);const before=sample();
  life.leg=3;life.t=station.stops[3].at;
  avatar.update(frame);const after=sample();
  const d=after.map((p,i)=>p.distanceTo(before[i]));
  assert.ok(Math.max(...d)<15,'wrist movement in cm '+d.map(x=>x.toFixed(2)));
});
