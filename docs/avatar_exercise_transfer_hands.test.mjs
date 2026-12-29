import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { createExercise, FITNESS } from './avatar_exercise.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('leaving floor yoga carries the reached palm targets into the next passage', { skip }, async () => {
  const { avatar, THREE, bone } = await load();
  const palms = ['palml', 'palmr'].map(bone);
  const exercise = createExercise({ routine: FITNESS, coached: true });
  exercise.start();
  exercise.goTo('yoga-set');
  exercise.goTo('yoFloor');
  let previous = null;
  function frame() {
    const state = exercise.update(1 / 60);
    avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 60,
      exercise: state.active ? { pose: state.pose, exitRemaining: state.exitRemaining } : null });
    const points = palms.map(p => p.getWorldPosition(new THREE.Vector3()));
    if (previous) for (let i = 0; i < 2; i++) {
      assert.ok(points[i].distanceTo(previous[i]) <= 4, 'palm moved more than 4 cm in a frame');
    }
    previous = points;
    return state;
  }
  for (let k = 0; k < 60 * 35; k++) {
    const state = frame();
    if (!state.preparing && state.seconds >= 1.37) break;
  }
  exercise.goTo('yoTree');
  for (let k = 0; k < 60 * 20; k++) {
    const state = frame();
    if (!state.preparing && state.seconds >= 1) break;
  }
});
