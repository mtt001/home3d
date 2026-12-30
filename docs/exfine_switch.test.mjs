import test from 'node:test';
import assert from 'node:assert/strict';
import * as motion from './avatar_exercise.js';
const {createExercise, FITNESS, STRETCH} = motion;
test('uncoached player can stop during a jack flight',()=>{
  const e=createExercise({routine:FITNESS});
  e.start(); e.goTo('jacks');
  let s;
  for(let n=0;n<600;n++){
    s=e.update(1/60);
    if(s.pose.hop>0 && !s.preparing) break;
  }
  assert.ok(s.pose.hop>0);
  assert.doesNotThrow(()=>e.stop());
});
test('uncoached player can leave a raised stretch',()=>{
  const e=createExercise({routine:STRETCH});
  e.start();
  for(let n=0;n<180;n++) e.update(1/60);
  assert.doesNotThrow(()=>e.stop());
  for(let n=0;n<600;n++) e.update(1/60);
});

test('switch accepts the uncoached player floor argument',()=>{
  const from=motion.standPose(), ready=motion.standPose();
  const passage=motion.prepareSwitch(null,from,FITNESS[0],ready,.7,0);
  assert.ok(passage);
  passage.poseAt(motion.makePose(),.35,ready);
});
