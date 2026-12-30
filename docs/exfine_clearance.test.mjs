import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('calf stretch release keeps forearm axes outside the shirt',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked'),g=mesh.geometry;
  const {skinIndex,skinWeight,position}=g.attributes,kind=new Uint8Array(position.count);
  for(let i=0;i<kind.length;i++){
    let max=-1,j=0;
    for(let k=0;k<4;k++)if(skinWeight.getComponent(i,k)>max){max=skinWeight.getComponent(i,k);j=skinIndex.getComponent(i,k);}
    if(/^(hips|spine-base|spine-mid|spine|spine1|spine2)$/i.test(mesh.skeleton.bones[j]?.name))kind[i]=1;
  }
  const faces=[],index=g.index;
  for(let i=0;i<(index?index.count:position.count);i+=3){
    const f=[0,1,2].map(k=>index?index.getX(i+k):i+k);
    if(f.reduce((n,j)=>n+kind[j],0)>=2)faces.push(f);
  }
  const nodes=['lowerarml','palml','lowerarmr','palmr'].map(bone);
  const p=nodes.map(()=>new T.Vector3()),v=Array.from({length:3},()=>new T.Vector3());
  const ray=new T.Ray(),hit=new T.Vector3();
  const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo('stretch-set');
  let stopped=false;
  for(let i=0;i<5000;i++){
    const s=ex.update(1/30);
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:s.active?s:null});
    avatar.root.updateMatrixWorld(true);
    if(stopped){
      nodes.forEach((b,j)=>b.getWorldPosition(p[j]));
      for(const f of faces){
        f.forEach((n,j)=>mesh.getVertexPosition(n,v[j]).applyMatrix4(mesh.matrixWorld));
        for(let j=0;j<4;j+=2){
          ray.origin.copy(p[j]);ray.direction.copy(p[j+1]).sub(p[j]);
          const length=ray.direction.length();ray.direction.normalize();
          const q=ray.intersectTriangle(v[0],v[1],v[2],false,hit);
          assert.ok(!q||q.distanceTo(p[j])>length,'forearm axis crosses shirt');
        }
      }
    }
    if(!stopped&&!s.preparing&&s.move==='calf'&&s.seconds>=4-1e-8){ex.stop();stopped=true;}
    if(stopped&&!s.active)break;
  }
  assert.ok(stopped);
});
