import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('idle arms return to the same pose after an activity', {skip},async()=>{
  const {avatar,bone}=await load();
  const opts={x:0,z:0,yaw:0,visible:true,dt:1/60};
  const step=life=>avatar.update({...opts,life});
  for(let i=0;i<120;i++)step(null);
  const arms=['upperarml','upperarmr'].map(bone);
  assert.ok(arms.every(Boolean));
  const before=arms.map(b=>b.quaternion.clone());
  for(let i=0;i<180;i++)step({id:'phone',t:3+i/60,weight:1});
  for(let i=0;i<180;i++)step(null);
  arms.forEach((b,i)=>assert.ok(b.quaternion.angleTo(before[i])<.08,'idle arm '+i));
});
test('production counter mug thumb remains on the ceramic at two seconds', {skip},async()=>{
  const {avatar,THREE:T}=await load();
  const {readFileSync}=await import('node:fs');
  const {station}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture);
  const life={...station('coffee',model.furniture,nav,nav.spawn()),choreography:true,weight:1};
  const opts={x:life.end.x,z:life.end.y,yaw:life.yaw,visible:true,dt:1/60,life};
  for(let i=0;i<=120;i++){life.t=i/60;avatar.update(opts)}
  const skin=avatar.root.getObjectByName('outfit-baked'),p=skin.userData.parts.find(p=>p.name==='outfit-thumb-r');
  const cup=avatar.root.getObjectByName('life-R'),v=new T.Vector3();
  let gap=Infinity,z;
  for(let j=0;j<p.vertexCount;j++){
    cup.worldToLocal(skin.localToWorld(skin.getVertexPosition(p.vertexStart+j,v)));
    const d=Math.max(Math.hypot(v.x+7,v.z)-(4+0.8*(v.y+4.6)/9.4),Math.abs(v.y)-5);
    if(d<gap){gap=d;z=v.z}
  }
  console.log({gap,z});
  assert.ok(gap>=-.01 && gap<.15 && z>2.5,'thumb contact '+gap+' z '+z);
});
