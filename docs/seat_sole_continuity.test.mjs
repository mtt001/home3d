import test from 'node:test';
import assert from 'node:assert/strict';

const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
test('a seat reversal keeps the drawn sneaker soles continuous',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs'),{avatar,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const soles=['l','r'].map(side=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+side);
    const foot=mesh.skeleton.bones.find(b=>b.name.toLowerCase()==='foot'+side);
    const inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)],p=new T.Vector3();
    for(let j=0;j<part.vertexCount;j++)p.add(new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv));
    return {foot,p:p.multiplyScalar(1/part.vertexCount),last:null};
  });
  for(let i=0;i<240;i++){
    const seated=i>=90&&i<155;
    avatar.update({x:seated?60:0,z:seated?80:0,yaw:seated?Math.PI/2:0,visible:true,dt:1/60,seated,seatOffset:5});
    avatar.root.updateMatrixWorld(true);
    for(const s of soles){
      const p=s.p.clone().applyMatrix4(s.foot.matrixWorld);
      if(s.last)assert.ok(p.distanceTo(s.last)<=8,`frame ${i}: ${p.distanceTo(s.last).toFixed(2)} cm`);
      s.last=p;
    }
  }
});
