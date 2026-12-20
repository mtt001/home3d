import test from 'node:test';
import assert from 'node:assert/strict';
import { naturalness } from '../tools/motion_qa.mjs';
import { hands } from '../docs/owner_life_pose.js';
import { followThrough } from '../docs/motion_dynamics.js';

test('cup and remote clear their resting planes along curved reaches', () => {
  for (const id of ['coffee', 'tv']) {
    const hand = (t) => hands(id, t)[1];
    const start = hand(0),
      end = hand(Math.PI / 1.35);
    const mid = hand(Math.acos(1 - 2 * Math.cbrt(0.5)) / 1.35);
    assert.ok(mid[1] > (start[1] + end[1]) / 2 + 2);
    assert.ok(mid[2] > start[2] && mid[2] < end[2]);
  }
});
test('older outfits without animated regions are supported', () => {
  assert.equal(followThrough({ getObjectByName: () => null }), null);
});
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('measured phase, pelvis jerk, alternating support and flight', { skip }, async () => {
  const rows = await naturalness();
  console.table(rows);
  assert.equal(rows.length, 6);
  for (const row of rows) assert.ok(row.pass, JSON.stringify(row));
});

test('hair and hem lag without overwriting portrait uploads or accumulating ranges', { skip }, async () => {
  const T = await import(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
  const position = new T.Float32BufferAttribute([0, 1.81, 0, 0, -0.86, 0, 0, 0, 0], 3);
  const parts = ['outfit-swept-side-part', 'outfit-smooth-shirt-torso'].map((name, vertexStart) => ({
    name,
    vertexStart,
    vertexCount: 1,
  }));
  const step = followThrough({
    getObjectByName: () => ({ geometry: { attributes: { position } }, userData: { parts } }),
  });
  position.addUpdateRange(6, 3);
  for (let i = 0; i < 120; i++) step(1 / 60, 0.5, 1, 0);
  assert.ok(position.getX(1) > position.getX(0) && position.getX(0) > 0);
  step(1 / 60, 0, 0, 0);
  assert.ok(position.getZ(0) > 0);
  for (let i = 0; i < 180; i++) step(1 / 60, 0, 0, 0);
  assert.ok(Math.abs(position.getX(1)) < 1e-5);
  assert.equal(position.updateRanges.length, 3);
  assert.equal(position.updateRanges[0].start, 6);
});
