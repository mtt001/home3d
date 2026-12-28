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

test('window smoothing does not hold an elbow inside the torso',{skip},async()=>{
 const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
 const root=new T.Group();
 const bone=(name,parent,x,y,z)=>{
  const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);return b;
 };
 bone('Hips',root,0,70,0);bone('Neck',root,0,145,0);
 const left=bone('UpperArmL',root,-18,135,0);
 const elbow=bone('LowerArmL',left,0,-25,0);
 bone('PalmL',elbow,0,-25,0);
 bone('UpperArmR',root,18,135,0);
 left.rotation.z=-.8;root.updateMatrixWorld(true);
 const limit=createArmContinuity(root);
 for(let i=0;i<12;i++){
  left.rotation.z=1.2;limit(1/60);
  const p=elbow.getWorldPosition(new T.Vector3());
  assert.ok(Math.abs(p.x)>=15||Math.abs(p.z)>=9,'elbow inside torso');
 }
});

test('a moving shoulder still limits the drawn wrist',{skip},async()=>{
 const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
 const root=new T.Group(),upper=new T.Bone(),lower=new T.Bone(),palm=new T.Bone();
 upper.name='UpperArmL';lower.name='LowerArmL';palm.name='PalmL';
 root.add(upper);upper.add(lower);lower.add(palm);
 lower.position.y=30;palm.position.y=25;lower.rotation.z=1.4;
 root.updateMatrixWorld(true);
 const limit=createArmContinuity(root),last=palm.getWorldPosition(new T.Vector3());
 root.position.x=14;limit(1/60);
 assert.ok(palm.getWorldPosition(new T.Vector3()).distanceTo(last)<=7.1);
});

test('a returning window arm reports when it has reached rest',{skip},async()=>{
 const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
 const root=new T.Group(),upper=new T.Bone(),lower=new T.Bone(),palm=new T.Bone();
 upper.name='UpperArmL';lower.name='LowerArmL';palm.name='PalmL';
 root.add(upper);upper.add(lower);lower.add(palm);
 lower.position.y=30;palm.position.y=25;upper.rotation.z=1.2;
 root.updateMatrixWorld(true);
 const limit=createArmContinuity(root);
 let returning=true;
 for(let i=0;i<24;i++){
  upper.rotation.z=0;
  const limited=limit(1/60,false);
  if(i===0)assert.equal(limited,true);
  returning=limited;
 }
 assert.equal(returning,false);
});
