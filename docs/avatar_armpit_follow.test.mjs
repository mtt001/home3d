import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {shirtProbe} from '../tools/shirt_probe.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

test('raised arms keep the day, sport and sleep armholes smooth',
 {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const rig=await load(),{avatar}=rig;
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const st=station('stretch',m.furniture,createNav(m,()=>m.furniture),{x:840,y:340,yaw:0});
 for(const [cloth,limit] of [['day',1.41],['sport',1.38],['sleep',1.39]]){
  avatar.root.visible=false;avatar.setOutfit(cloth);
  for(let f=0;f<90;f++)avatar.update({visible:true,dt:1/60,x:st.end.x-0,z:st.end.y,yaw:st.yaw,
   life:{id:'stretch',weight:1,choreography:true,t:1.85}});
  const result=shirtProbe(rig).measure();
  console.log(cloth,result);
  assert.ok(result.worst<=limit&&result.gap<1e-4&&result.over===0,JSON.stringify({cloth,result}));
 }
 avatar.hide();
});
