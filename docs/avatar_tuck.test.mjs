import test from 'node:test';
import assert from 'node:assert/strict';
import {createArmReach} from './avatar_rig.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('tucked elbows hang lower and nearer the ribs while the hand stays on its target',{skip},async()=>{
  const {avatar,THREE,bone}=await load();
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30});
  const parts=Object.fromEntries(['upperarm','lowerarm','palm'].flatMap((n,i)=>
    ['L','R'].map(s=>[['arm','fore','palm'][i]+s,bone(n+s.toLowerCase())])));
  const arms=createArmReach({THREE,root:avatar.root,parts});
  const point=b=>b.getWorldPosition(new THREE.Vector3());
  const shoulder=point(parts.armR);
  const out=Math.sign(shoulder.x-point(parts.armL).x);
  // Working height, close to the belly: the case that used to fly the elbow back.
  const target=new THREE.Vector3(shoulder.x+out*11,shoulder.y-28,shoulder.z-18);
  const solve=tuck=>{
    const r=arms.reachTo(target,'R',{tuck});
    const found={error:r.error,elbow:point(parts.foreR)};
    arms.restore(); avatar.root.updateMatrixWorld(true);
    return found;
  };
  const loose=solve(0), held=solve(1);
  assert.ok(held.error<.1);
  assert.ok((loose.elbow.x-held.elbow.x)*out>3,'elbow comes in towards the ribs');
  assert.ok(loose.elbow.y-held.elbow.y>1,'and hangs lower');
});
