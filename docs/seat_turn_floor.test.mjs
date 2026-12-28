import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
test('turning toward Sara keeps the sneaker soles above the floor',{skip},async()=>{
 const {load}=await import('../tools/motion_fixture.mjs'),{avatar,THREE:T}=await load();
 const mesh=avatar.root.getObjectByName('outfit-baked');
 const samples=['l','r'].map(side=>{
  const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+side);
  const foot=mesh.skeleton.bones.find(b=>b.name.toLowerCase()==='foot'+side);
  const inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
  return {foot,points:Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
   .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv))};
 });
 const dt=1/60;
 for(let i=0;i<120;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt});
 let lowest=Infinity;
 for(let i=0;i<120;i++){
  avatar.update({x:0,z:0,yaw:2.6*Math.min(1,i/60),play:{reaches:[],carrying:true},visible:true,dt});
  avatar.root.updateMatrixWorld(true);
  for(const {foot,points} of samples)for(const p of points)lowest=Math.min(lowest,p.clone().applyMatrix4(foot.matrixWorld).y);
 }
 console.log({lowest});
 assert.ok(lowest>=-.5,'sole below floor '+lowest.toFixed(2));
});
