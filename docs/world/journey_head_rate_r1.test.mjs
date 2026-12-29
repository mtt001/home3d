import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createJourneyPoseGuard} from './journey_pose_guard.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'no Three.js';
for(const hz of [30,60])test(`route head turns below 8 degrees per 30 Hz frame at ${hz} Hz`,{skip},async()=>{
  const T=await import(pathToFileURL(path).href),root=new T.Group(),head=new T.Bone();
  head.name='head';root.add(head);
  const guard=createJourneyPoseGuard(T,root),q=new T.Quaternion(),last=new T.Quaternion();
  guard.step(0,true,null,false,1/hz);head.getWorldQuaternion(last);
  let peak=0;
  for(let i=1;i<=hz;i++){
    head.rotation.y=1.2;guard.step(i/hz,true,null,false,1/hz);
    head.getWorldQuaternion(q);peak=Math.max(peak,last.angleTo(q)*180/Math.PI);last.copy(q);
  }
  assert.ok(peak<8*30/hz,`peak ${peak} degrees`);
  assert.ok(Math.abs(head.rotation.y-1.2)<.001,'arrives');
});
