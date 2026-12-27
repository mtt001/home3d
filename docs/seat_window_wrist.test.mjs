import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createArmContinuity} from './arm_continuity.js';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
test('a window reach returning to rest cannot jump the wrist',{skip},async()=>{
 const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
 const root=new T.Group(),upper=new T.Bone(),lower=new T.Bone(),palm=new T.Bone();
 upper.name='upperarmL';lower.name='lowerarmL';palm.name='palmL';
 root.add(upper);upper.add(lower);lower.add(palm);
 lower.position.y=30;palm.position.y=25;root.updateMatrixWorld(true);
 const limit=createArmContinuity(root),last=palm.getWorldPosition(new T.Vector3());
 for(let i=0;i<20;i++){
  upper.rotation.z=i<10?1.2:0;lower.rotation.z=i<10?.4:0;
  limit(1/60);
  const now=palm.getWorldPosition(new T.Vector3());
  assert.ok(now.distanceTo(last)<=7.1,'wrist step '+now.distanceTo(last));
  last.copy(now);
 }
});
