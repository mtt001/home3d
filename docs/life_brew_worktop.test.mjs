// Pour-over: taking the dose cup from the grinder and putting it back, the hand stays above the worktop.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('brew: no finger goes into the worktop',{skip},async t=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const {sculptedHands}=await import('../tools/hands_fixture.mjs');
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),p=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,THREE:T}=await load(),root=avatar.root,h=await sculptedHands(T,root);
 const cab=model.furniture.find(f=>f.id==='廚房-9'),v=new T.Vector3(),mesh=h.mesh;
 let low=Infinity,at=0;
 for(let f=0;f<=20*30;f++){
  const time=f/30,life={...p,id:'brew',choreography:true,t:time,weight:1};
  avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/30,life});h.update(life,1/30,f===0);
  if(time<12)continue;
  root.updateMatrixWorld(true);
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
   mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
   if(Math.abs(v.x-cab.x)>cab.w/2||Math.abs(v.z-cab.y)>cab.d/2)continue;
   if(v.y-p.height<low){low=v.y-p.height;at=time;}
  }
 }
 avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/30,life:null});
 t.diagnostic('lowest hand point over the worktop '+low.toFixed(2)+' cm at '+at.toFixed(2)+' s');
 assert.ok(low>=-.2,`a finger is ${(-low).toFixed(2)} cm into the worktop at ${at.toFixed(2)} s`);
});
