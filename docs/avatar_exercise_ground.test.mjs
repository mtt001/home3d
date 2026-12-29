import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('a long plank does not sink him into the floor',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load(),hips=bone('hips'),p=new T.Vector3();
  const show=exercise=>avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,exercise});
  const height=()=>{avatar.root.updateMatrixWorld(true);return hips.getWorldPosition(p).y;};
  for(let i=0;i<60;i++)show(null);
  const before=height(),ex=createExercise({routine:FITNESS,coached:true});
  ex.start();ex.goTo('plank');
  for(let i=0;i<60*180;i++){const s=ex.update(1/60);if(s.move!=='plank')ex.goTo('plank');show({pose:s.pose,exitRemaining:s.exitRemaining});}
  ex.stop();
  for(let i=0,s;i<60*20&&(s=ex.update(1/60)).active;i++)show({pose:s.pose,exitRemaining:s.exitRemaining});
  for(let i=0;i<60;i++)show(null);
  assert.ok(Math.abs(height()-before)<1.5,`hips ${before.toFixed(1)} before, ${height().toFixed(1)} after`);
});
test('the way into the first form keeps its longer time when no foot moves',()=>{
  const ex=createExercise({routine:FITNESS,coached:true});
  ex.start();ex.goTo('baduanjin-set');ex.goTo('bdjToes');
  let s=ex.update(1/60);
  for(let i=0;i<900&&(s.preparing||s.move!=='bdjToes');i++)s=ex.update(1/60);
  for(let i=0;i<198;i++)s=ex.update(1/60);
  ex.goTo('bdjSky');
  let time=0;do{s=ex.update(1/60);time+=1/60;}while((s.preparing||s.tip==='準備')&&time<5);
  assert.ok(time>1.2,`the passage takes ${time.toFixed(2)} s`);
});
