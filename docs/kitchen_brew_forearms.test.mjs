import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';

test('forearms clear one another while returning the lid', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 let closest=Infinity,where;
 for(let i=0;i<=930;i++){
  const time=i/60;
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,
   life:{...spot,id:'brew',choreography:true,t:time,weight:Math.min(1,time*1.6)}});
  if(time<15.4)continue;
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  const l=at('lowerarml'),r=at('lowerarmr'),lp=at('palml'),rp=at('palmr');
  for(let j=0;j<=30;j++)for(let k=0;k<=30;k++)
   {const d=l.clone().lerp(lp,j/30).distanceTo(r.clone().lerp(rp,k/30)); if(d<closest){closest=d;where=[time,j/30,k/30];}}
 }
 t.diagnostic('closest forearm centre lines cm '+closest.toFixed(2)+' at '+where);
 assert.ok(closest>9,'forearms should have room for their thickness');
});
