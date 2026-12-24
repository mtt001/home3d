import test from 'node:test';
import assert from 'node:assert/strict';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'Requires local Three r160';

test('moved off a seat and walking in the same frame: a shoe stays on the floor', { skip }, async () => {
  const { load } = await import('../tools/motion_fixture.mjs');
  const { avatar, bone, THREE } = await load();
  const y = (n) => bone(n).getWorldPosition(new THREE.Vector3()).y, dt = 1 / 30;
  for (let run = 0; run < 3; run++) {
    avatar.hide();
    for (let i = 0; i < 60 + run * 3; i++) avatar.update({ x: 0, z: 0, yaw: 1, visible: true, dt, seated: true, seatOffset: 1 });
    let walked = 0, high = 0;
    for (let i = 0; i < 36; i++) {
      walked += 150 * dt;
      avatar.update({ x: 600, z: 300 - walked, yaw: 0, visible: true, dt, seated: false, walking: true, walkDistance: walked });
      avatar.root.updateMatrixWorld(true);
      high = Math.max(high, Math.min(y('footl'), y('footr')));
    }
    assert.ok(high <= 10, `run ${run}: both shoes ${high.toFixed(0)} cm up`);
  }
});
