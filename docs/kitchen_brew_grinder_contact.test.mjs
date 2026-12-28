import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {sculptedHands} from '../tools/hands_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {SPOT} from './kitchen_coffee.js';

test('the curled right hand reaches the grinder during the switch press',{
 skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async t=>{
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(m.furniture);
 const nav=createNav(m,()=>m.furniture),p=station('brew',m.furniture,nav,nav.spawn());
 const {avatar,THREE:T}=await load(),h=await sculptedHands(T,avatar.root);
 const a=p.anchor.angle||0,c=Math.cos(a),s=Math.sin(a),v=new T.Vector3();
 const n=h.mesh.geometry.attributes.position.count/2;
 let gap=Infinity,depth=0,nearest,deepAt,deepPoint;
 for(let f=0;f<=840;f++){
  const life={...p,id:'brew',choreography:true,t:f/60,weight:1};
  avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/60,life});
  h.update(life,1/60,f===0);
  if(f<540)continue;
  h.mesh.updateWorldMatrix(true,false);
  for(let i=0;i<n;i++){
   h.mesh.getVertexPosition(i,v).applyMatrix4(h.mesh.matrixWorld);
   const dx=v.x-p.anchor.x,dz=v.z-p.anchor.y;
   const x=dx*c-dz*s,z=dx*s+dz*c,y=v.y-p.height;
   const sd=Math.min(
    Math.max(Math.hypot(x-SPOT.grinder[0],z-SPOT.grinder[2]-1)-4.1,17-y,y-31.5),
    Math.max(Math.abs(x-SPOT.grinder[0])-3,Math.abs(z-SPOT.grinder[2]-2)-2.5,2-y,y-22)
   );
   if(f===660&&Math.max(0,sd)<gap){gap=Math.max(0,sd);nearest=[x,y,z]}
   if(-sd>depth){depth=-sd;deepAt=f/60;deepPoint=[x,y,z]}
  }
 }
 t.diagnostic('grinder hand gap/depth cm '+[gap,depth].map(x=>x.toFixed(2))+' nearest '+nearest?.map(x=>x.toFixed(2))+' depthAt '+deepAt+' '+deepPoint?.map(x=>x.toFixed(2)));
 assert.ok(gap<=1.5,'hand must reach the grinder');
 assert.ok(depth<=1.5,'hand must remain outside the grinder');
});
