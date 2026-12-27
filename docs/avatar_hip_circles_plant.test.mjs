import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {DYNAMIC,makePose,movePose} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('hip circles move the pelvis beneath a relatively steady chest', {skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),move=DYNAMIC.find(m=>m.id==='dynHips'),p=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  let hips=0,chest=0,gap=0,count=0;
  for(let i=-40;i<=240;i++){
    movePose(p,move,4+Math.max(0,i)/60);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0)continue;
    hips=Math.max(hips,Math.abs(at('hips').x));
    chest=Math.max(chest,Math.abs(at('torso').x));
    gap=Math.max(gap,Math.abs(at('footl').y-at('footr').y));count++;
  }
  t.diagnostic(`frames ${count}, pelvis excursion ${hips.toFixed(2)} cm, chest ${chest.toFixed(2)} cm, ankle difference ${gap.toFixed(2)} cm`);
  assert.ok(count>200&&hips>8&&chest<hips*.65,'the chest sways with the pelvis');
  assert.ok(gap<1,'a planted shoe lifts during the circle');
});
