import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('rising brings the trunk forward early and returns to the standing pose', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load();
  const v=()=>new T.Vector3(), at=n=>bone(n).getWorldPosition(v());
  const base={x:0,z:0,yaw:0,visible:true,dt:1/60,seatOffset:0};
  avatar.hide();
  for(let i=0;i<90;i++)avatar.update(base);
  const sample=()=>{
    avatar.root.updateMatrixWorld(true);
    const hip=at('upperlegl').add(at('upperlegr')).multiplyScalar(.5);
    const trunk=at('neck').sub(hip);
    return {lean:Math.atan2(-trunk.z,trunk.y)*180/Math.PI,hip,
      knees:['l','r'].map(s=>at('lowerleg'+s)),head:at('head')};
  };
  for(let i=0;i<120;i++)avatar.update({...base,seated:true});
  const seated=sample();
  const frames=[seated];
  for(let i=0;i<132;i++){avatar.update({...base,seated:false});frames.push(sample());}
  assert.ok(frames[15].lean>27, 'lean over the feet before rising: '+frames[15].lean);
  assert.ok(Math.abs(frames.at(-1).lean)<8, 'standing settles upright');
  for(let i=1;i<frames.length;i++){
    for(let j=0;j<2;j++)
      assert.ok(frames[i].knees[j].distanceTo(frames[i-1].knees[j])<8,'knee handover frame '+i);
  }
});
