import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createAvatarGait} from './avatar_rig.js';

test('stooping preserves the shoe roll already drawn by walking', {
  skip: !(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async()=>{
  const {avatar,THREE:T,feet}=await load();
  avatar.update({visible:true,dt:1/60,x:0,z:0,yaw:0});
  const bones={};avatar.root.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o;});
  const model=avatar.root.children[0].children[0];
  const gait=createAvatarGait({THREE:T,model,bones,root:avatar.root});
  let peak=0;
  for(let i=0;i<60;i++){
    gait.restore();
    gait.apply({walk:1,idle:0,moving:true,phase:i/60,cycle:i/60,dt:1/60,floor:4.72});
    avatar.root.updateMatrixWorld(true);
    const before=feet.map(f=>f.getWorldQuaternion(new T.Quaternion()));
    gait.stoop(8);
    avatar.root.updateMatrixWorld(true);
    feet.forEach((f,j)=>{peak=Math.max(peak,before[j].angleTo(f.getWorldQuaternion(new T.Quaternion())));});
  }
  assert.ok(peak<.001,'extra shoe roll '+(peak*180/Math.PI).toFixed(2)+' degrees');
});
