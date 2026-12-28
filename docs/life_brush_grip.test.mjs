import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {sculptedHands} from '../tools/hands_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

test('his drawn left fingers close round the tumbler all through brushing and rinsing', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const nav=createNav(m,()=>m.furniture),a=station('brush',m.furniture,nav,nav.spawn());
 const {avatar,THREE:T}=await load(),hands=await sculptedHands(T,avatar.root);
 const v=new T.Vector3();
 let most=0;
 for(let i=0;i<=780;i++){
  const time=i/60,life={...a,id:'brush',choreography:true,t:time,weight:Math.min(1,time*1.6)};
  avatar.update({x:a.end.x,z:a.end.y,yaw:a.yaw,visible:true,dt:1/60,life});hands.update(life,1/60,i===0);
  if(time<1.8||i%12)continue;
  avatar.root.updateMatrixWorld(true);
  const cup=avatar.root.getObjectByName('life-rinse'),mesh=hands.mesh;
  mesh.updateWorldMatrix(true,false);
  const n=mesh.geometry.attributes.position.count/2;
  // Vertices of the hand under the base, where there is no cup for a finger to hold.
  let under=0;
  for(let k=n;k<2*n;k++){
   cup.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(k,v)));
   if(v.y<-4.5&&Math.hypot(v.x,v.z)<5)under++;
  }
  most=Math.max(most,under/n);
 }
 t.diagnostic('most of the hand under the cup '+(most*100).toFixed(1)+' %');
 assert.ok(most<.05,(most*100).toFixed(1)+' % of the hand is under the cup');
});
