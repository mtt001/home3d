import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelaxed, FADE_OUT, GESTURES } from './owner_relaxed.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE ? false : 'needs HOME3D_THREE_MODULE';
const DT = 1 / 30;

test('the weight moves every 8-20 s, gestures keep 12 s apart, and it all goes in .3 s', () => {
  const step = createRelaxed(7);
  let side = 1, moved = -1, last = null, ended = -Infinity, seen = new Set();
  for (let f = 0; f < 30 * 600; f++) {
    const t = f * DT, s = step(DT, 'stand');
    if (Math.sign(s.side) !== Math.sign(side)) {
      if (moved >= 0) assert.ok(t - moved > 7.9 && t - moved < 20.2, 'shift after ' + (t - moved));
      moved = t; side = s.side;
    }
    if (s.gesture && !last) { assert.ok(t - ended >= 12, 'gesture after ' + (t - ended)); seen.add(s.gesture); }
    if (!s.gesture && last) ended = t;
    last = s.gesture;
  }
  assert.equal(seen.size, GESTURES.length);
  let n = 0;
  while (step(DT, null).k > 0) n++;
  assert.ok(n * DT <= FADE_OUT + DT);
});

test('standing at ease the ankles stay put; walking off takes it away', { skip }, async () => {
  const { avatar, bone } = await load();
  const at = name => { avatar.root.updateMatrixWorld(true); const b = bone(name); return b.getWorldPosition(b.position.clone()); };
  const idle = { x: 0, z: 0, yaw: 0, visible: true, dt: DT };
  for (let i = 0; i < 150; i++) avatar.update(idle);
  assert.equal(avatar.ease.k, 1);
  const feet = ['footl', 'footr'].map(at);
  for (let i = 0; i < 30 * 60; i++) {
    avatar.update(idle);
    ['footl', 'footr'].forEach((name, j) => {
      const p = at(name);
      assert.ok(Math.hypot(p.x - feet[j].x, p.z - feet[j].z) < .05, name + ' slid');
    });
  }
  for (let i = 1; i <= 15; i++) avatar.update({ ...idle, z: -i * 2, walking: true, walkDistance: i * 2 });
  assert.equal(avatar.ease.k, 0);
});
