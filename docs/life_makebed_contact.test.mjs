import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {drawnFeet} from '../tools/home_jump_fixture.mjs';
import {houseStation} from './life_house.js';
import {createNav} from './fpv_nav.js';

test('knees stay outside the mattress while smoothing', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const nav=createNav(m,()=>m.furniture),a=houseStation('bed',m.furniture,nav,{x:700,y:300});
 const stop=a.stops[1],bed=m.furniture.find(f=>f.id==='和室-4');
 const {avatar,bone,feet,THREE:T}=await load(),soles=drawnFeet(T,avatar,feet);
 let intrusion=-Infinity,air=0;
 const c=Math.cos(bed.angle||0),s=Math.sin(bed.angle||0);
 for(let i=0;i<=240;i++){
  const time=stop.at+i/30;
  avatar.update({x:stop.end.x,z:stop.end.y,yaw:stop.yaw,visible:true,dt:1/30,
   life:{...a,id:'bed',leg:1,t:time,weight:1,choreography:true}});
  if(i===0)await new Promise(r=>setTimeout(r,30));
  if(i<30)continue;
  air=Math.max(air,Math.min(soles.contact(0).point.y,soles.contact(1).point.y));
  for(const side of ['l','r']){
   const p=bone('lowerleg'+side).getWorldPosition(new T.Vector3()),x=p.x-bed.x,z=p.z-bed.y;
   const edge=Math.min(bed.w/2-Math.abs(x*c-z*s),bed.d/2-Math.abs(x*s+z*c));
   if(p.y<(bed.elev||0)+bed.h+20&&p.y>(bed.elev||0)+bed.h-18)intrusion=Math.max(intrusion,edge);
  }
 }
 t.diagnostic('maximum knee centre inside mattress edge cm '+intrusion.toFixed(2)+' lowest shoe above floor '+air.toFixed(2));
 assert.ok(intrusion<0,'knee centre must stay outside the mattress');
 assert.ok(air<1,'at least one shoe must stay on the floor');
});
