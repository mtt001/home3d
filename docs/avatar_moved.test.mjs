import test from 'node:test';
import assert from 'node:assert/strict';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'Requires local Three r160';

test('moved off a seat, walking at once or a frame or two later: a shoe stays on the floor', { skip }, async () => {
  const { load } = await import('../tools/motion_fixture.mjs');
  const { avatar, bone, THREE } = await load();
  const y = (n) => bone(n).getWorldPosition(new THREE.Vector3()).y, dt = 1 / 60;
  for (const wait of [0, 1, 2, 4]) {
    avatar.hide();
    for (let i = 0; i < 120; i++) avatar.update({ x: 0, z: 0, yaw: 1, visible: true, dt, seated: true, seatOffset: 1 });
    let walked = 0, high = 0;
    for (let i = 0; i < 72; i++) {
      const walking = i >= wait;
      if (walking) walked += Math.min(150, 20 + i * 400 * dt) * dt;
      avatar.update({ x: 600, z: 300 - walked, yaw: 0, visible: true, dt, seated: false, walking, walkDistance: walked });
      avatar.root.updateMatrixWorld(true);
      high = Math.max(high, Math.min(y('footl'), y('footr')));
    }
    assert.ok(high <= 10, `walking after ${wait} frames: both shoes ${high.toFixed(0)} cm up`);
  }
});
