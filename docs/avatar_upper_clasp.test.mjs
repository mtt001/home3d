import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {MOBILITY,makePose,movePose} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('upper back stretch presses the palms together at shoulder height', {skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),move=MOBILITY.find(m=>m.id==='upperBack'),p=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  const normal=n=>new T.Vector3(0,0,-1).applyQuaternion(bone(n).getWorldQuaternion(new T.Quaternion()));
  let gap=0, opposed=1,height=0,forward=Infinity,count=0;
  for(let i=-40;i<=240;i++){
    const sec=Math.max(0,i)/60;movePose(p,move,sec);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0||sec<3.25||sec>4.15)continue;
    const l=at('palml'),r=at('palmr'),axis=r.clone().sub(l).normalize();
    const shoulder=at('upperarml').lerp(at('upperarmr'),.5),mid=l.clone().lerp(r,.5);
    gap=Math.max(gap,l.distanceTo(r));opposed=Math.min(opposed,normal('palml').dot(axis),-normal('palmr').dot(axis));
    height=Math.max(height,Math.abs(mid.y-shoulder.y));forward=Math.min(forward,shoulder.z-mid.z);count++;
  }
  t.diagnostic(`frames ${count}, wrist gap ${gap.toFixed(2)} cm, inward normal ${opposed.toFixed(2)}, height error ${height.toFixed(2)} cm, forward ${forward.toFixed(2)} cm`);
  assert.ok(count>30);
  assert.ok(gap>=2&&gap<=3.5,'palms must meet without crossing');
  assert.ok(opposed>.75,'palm faces must point toward each other');
  assert.ok(height<8&&forward>35,'arms must extend at shoulder height');
});
