import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)&&'no Three.js';
for(const hz of [30,60])test(`press to 八段錦 blends hands at a time-based speed at ${hz} Hz`,{skip},()=>{
  const e=createExercise({routine:FITNESS});e.start();assert.ok(e.goTo('pushup'));
  for(let i=0;i<hz*5;i++)e.update(1/hz);
  const prev=e.state.pose.hands.map(h=>[h.s,h.f,h.u]);
  assert.ok(e.goTo('baduanjin-set'));
  let peak=0;
  for(let i=0;i<hz*2;i++){
    const s=e.update(1/hz);
    s.pose.hands.forEach((h,j)=>{
      peak=Math.max(peak,Math.hypot(h.s-prev[j][0],h.f-prev[j][1],h.u-prev[j][2])*hz);
      prev[j]=[h.s,h.f,h.u];
    });
  }
  assert.ok(peak<210,`peak ${peak.toFixed(2)} cm/s`);
});
