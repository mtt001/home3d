import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyStance } from '../docs/owner_daily_stance.js';

test('phone changes the supporting leg gradually while keeping the feet planted', () => {
  const a = dailyStance('phone', 1, false, 5);
  const b = dailyStance('phone', 1, false, 15);
  const c = dailyStance('phone', 1, false, 25);
  assert.ok(a.side > .9 && b.side < -.9 && c.side > .9);
  assert.equal(b.liftL, 0);
  assert.equal(b.liftR, 0);
  assert.ok(Math.abs(dailyStance('phone', 1, false, 11.5).side) < .01);
});

test('vacuum strokes lift the stepping shoe while the support stays planted', async () => {
  const { vacuumStep } = await import('../docs/standing_work.js');
  const stride = [[0, 0], [0, 0]];
  let left = false, previous;
  for (let i = 0; i <= 360; i++) {
    const shift = vacuumStep(stride, i * Math.PI / 180, 1);
    assert.ok(stride[0][1] === 0 || stride[1][1] === 0);
    assert.ok(shift >= 0 && shift <= 15);
    if (previous != null) assert.ok(Math.abs(shift - previous) < .14);
    previous = shift;
    left ||= stride[0][1] > 0;
    assert.equal(stride[1][1], 0);
    assert.equal(stride[1][0], 0);
  }
  assert.ok(left);
  vacuumStep(stride, 1, 0);
  assert.deepEqual(stride, [[0, 0], [0, 0]]);
});
