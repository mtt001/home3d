import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';

test('the drawn arm clears the fridge when the filter is set down', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const f=model.furniture.find(f=>f.id==='廚房-14'),c=Math.cos(f.angle||0),s=Math.sin(f.angle||0);
 const {avatar,THREE:T}=await load(),meshes=[];
 avatar.root.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight,idx=[];
  for(let i=0;i<si.count;i++){
   let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
   if(/upperarm|clav|shoulder|sleeve|lowerarm|forearm|elbow/i.test(m.skeleton.bones[si.getComponent(i,b)].name))idx.push(i);
  }
  if(idx.length)meshes.push({m,idx});
 });
 assert.ok(meshes.length);
 const v=new T.Vector3();let depth=-Infinity;
 for(let i=0;i<=2100;i++){
  const time=i/60;
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,
   life:{...spot,id:'brew',choreography:true,t:time,weight:Math.min(1,time*1.6)}});
  if(time<34||time>35)continue;
  avatar.root.updateMatrixWorld(true);
  for(const {m,idx} of meshes)for(const j of idx){
   m.getVertexPosition(j,v).applyMatrix4(m.matrixWorld);
   const x=v.x-f.x,z=v.z-f.y;
   depth=Math.max(depth,Math.min(f.w/2-Math.abs(x*c-z*s),f.d/2-Math.abs(x*s+z*c),v.y,f.h-v.y));
  }
 }
 t.diagnostic('deepest arm into fridge cm '+depth.toFixed(2));
 assert.ok(depth<1.5,'arm must clear the fridge');
});
