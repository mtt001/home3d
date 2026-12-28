import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {sculptedHands} from '../tools/hands_fixture.mjs';

test('his drawn left hand touches the cup it supports', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const {avatar,THREE:T}=await load(),hands=await sculptedHands(T,avatar.root);
 const v=new T.Vector3();
 let gap=0,depth=0,face=Infinity;
 for(let i=0;i<=300;i++){
  const time=i/60,life={id:'coffee',weight:1,choreography:true,t:time};
  avatar.update({x:40,z:85,yaw:1.4,visible:true,dt:1/60,life});hands.update(life,1/60,i===0);
  if(time<2.6||i%12)continue;
  avatar.root.updateMatrixWorld(true);
  const cup=avatar.root.getObjectByName('life-R'),mesh=hands.mesh;
  mesh.updateWorldMatrix(true,false);
  const n=mesh.geometry.attributes.position.count/2;
  let near=Infinity;
  const lip=cup.localToWorld(new T.Vector3(-7,5,4.8)).y;
  for(let k=n;k<2*n;k++){
   mesh.localToWorld(mesh.getVertexPosition(k,v));
   if(time>2.9&&time<4.2)face=Math.min(face,lip-v.y);
   cup.worldToLocal(v);
   // The cup is 10 cm high about x = -7, a little wider towards the lip.
   const sd=Math.max(Math.hypot(v.x+7,v.z)-(4.4+.08*v.y),Math.abs(v.y)-5);
   near=Math.min(near,Math.max(0,sd));depth=Math.max(depth,-sd);
  }
  gap=Math.max(gap,near);
 }
 t.diagnostic('gap '+gap.toFixed(2)+' cm, depth '+depth.toFixed(2)+' cm, highest point under the lip '+face.toFixed(2)+' cm');
 assert.ok(gap<.5,'hand hovers '+gap.toFixed(1)+' cm from the cup');
 assert.ok(face>1.5,'the supporting hand comes up to his face');
 assert.ok(depth<.6,'hand '+depth.toFixed(1)+' cm inside the cup');
});
