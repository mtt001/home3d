import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('both sofa soles stay flat and planted throughout the rise', {skip}, async()=>{
  const {avatar,feet,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked'), v=new T.Vector3();
  const soles=feet.map((foot,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]);
    const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
    return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
      .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
  });
  avatar.hide();
  let first=null, worst=0, ground=0, tilt=0;
  for(let i=0;i<300;i++){
    const seated=i>=90&&i<200;
    avatar.update({x:seated?28:0,z:0,yaw:-Math.PI/2,seated,seatOffset:1,visible:true,dt:1/60});
    if(i<190||i>=287)continue;
    avatar.root.updateMatrixWorld(true);
    const points=feet.map((f,j)=>soles[j].map(p=>v.copy(p).applyMatrix4(f.matrixWorld).clone()));
    if(!first)first=points.map(a=>a.map(p=>p.clone()));
    for(let j=0;j<2;j++){
      ground=Math.max(ground,Math.abs(Math.min(...points[j].map(p=>p.y))));
      for(let k=0;k<points[j].length;k++){
        const p=points[j][k], q=first[j][k];
        worst=Math.max(worst,Math.hypot(p.x-q.x,p.z-q.z));
        tilt=Math.max(tilt,Math.abs(p.y-q.y));
      }
    }
  }
  assert.ok(ground<1,`sole floor error ${ground.toFixed(2)} cm`);
  assert.ok(worst<1,`sole slide ${worst.toFixed(2)} cm`);
  assert.ok(tilt<1,`sole tilt displacement ${tilt.toFixed(2)} cm`);
});
