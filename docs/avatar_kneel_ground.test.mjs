// Down on one knee one ankle is held off the floor. Turning while kneeling must not lower the figure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('60 s of petting, turning to the dog, leaves him on the floor', { skip }, async () => {
  const { avatar, feet, bone, THREE } = await load();
  const at = (node) => node.getWorldPosition(new THREE.Vector3()).y;
  const hip = bone('upperlegl'), knee = bone('lowerlegl'), dt = 1 / 30;
  let time = 0;
  const step = (play, yaw = 0) => { avatar.update({ visible: true, x: 0, z: 0, yaw, dt, time: time += dt, play }); avatar.root.updateMatrixWorld(true); };
  avatar.hide();
  for (let i = 0; i < 60; i++) step(null);
  let first = null;
  for (let i = 0; i < 60 / dt; i++) {
    const age = i * dt;
    step({ phase: 'pet', age, bend: Math.min(1, age / .9), weight: 1, hand: 1, target: new THREE.Vector3(0, 34, -48) },
      .9 * Math.floor(age / 4) % (2 * Math.PI));
    if (age < 2) continue;
    const now = [at(hip), at(knee), Math.min(...feet.map(at))];
    first ??= now;
    assert.ok(now[2] > 4.2, `shoe through the floor, ${now[2].toFixed(1)} cm after ${age.toFixed(0)} s`);
    // Stepping round, both shoes may be up for a moment; once he has turned, one is down again.
    if (age % 4 > 3.5) assert.ok(Math.abs(now[2] - 4.72) < .5, `shoe at ${now[2].toFixed(1)} cm after ${age.toFixed(0)} s`);
    assert.ok(Math.abs(now[0] - first[0]) < 8, `hip moved from ${first[0].toFixed(1)} to ${now[0].toFixed(1)} cm after ${age.toFixed(0)} s`);
  }
});
