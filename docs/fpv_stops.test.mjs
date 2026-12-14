import test from 'node:test';
import assert from 'node:assert/strict';
import { createStopQueue } from './fpv_stops.js';

// Straight-line planner; targets with x < 0 are unreachable.
const plan = (from, to) => (to.x < 0 ? [] : [{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, { x: to.x, y: to.y }]);

test('three taps are walked in order, each leg planned from the previous goal', () => {
  const q = createStopQueue({ plan });
  const first = q.start({ x: 0, y: 0 }, { x: 100, y: 0 });
  assert.deepEqual(first.goal, { x: 100, y: 0 });
  assert.equal(q.index, 1); assert.equal(q.total, 1);
  assert.ok(q.add(first.goal, { x: 100, y: 100 }));
  assert.ok(q.add(first.goal, { x: 0, y: 100 }));
  assert.equal(q.total, 3); assert.equal(q.remaining, 2);
  assert.deepEqual(q.pendingPath()[0], { x: 100, y: 50 }, 'second leg starts at the first goal');
  assert.deepEqual(q.stopGoals(), [{ x: 100, y: 100 }, { x: 0, y: 100 }]);
  const second = q.next({ x: 100, y: 0 });
  assert.deepEqual(second.goal, { x: 100, y: 100 }); assert.equal(q.index, 2);
  const third = q.next({ x: 100, y: 100 });
  assert.deepEqual(third.goal, { x: 0, y: 100 }); assert.equal(q.index, 3);
  assert.equal(q.next({ x: 0, y: 100 }), null);
  assert.equal(q.index, 0);
});

test('next() re-plans from the real position', () => {
  const q = createStopQueue({ plan });
  const leg = q.start({ x: 0, y: 0 }, { x: 10, y: 0 });
  q.add(leg.goal, { x: 50, y: 0 });
  const next = q.next({ x: 20, y: 0 });
  assert.deepEqual(next.path[0], { x: 35, y: 0 });
});

test('unreachable stops are refused and do not count', () => {
  const q = createStopQueue({ plan });
  assert.equal(q.start({ x: 0, y: 0 }, { x: -5, y: 0 }), null);
  assert.equal(q.total, 0);
  const leg = q.start({ x: 0, y: 0 }, { x: 10, y: 0 });
  assert.equal(q.add(leg.goal, { x: -1, y: 0 }), null);
  assert.equal(q.total, 1); assert.equal(q.remaining, 0);
});

test('clear() empties the queue and start() resets the count', () => {
  const q = createStopQueue({ plan });
  const leg = q.start({ x: 0, y: 0 }, { x: 10, y: 0 });
  q.add(leg.goal, { x: 20, y: 0 });
  q.clear();
  assert.equal(q.remaining, 0); assert.equal(q.total, 0); assert.equal(q.index, 0);
  q.start({ x: 0, y: 0 }, { x: 5, y: 0 });
  assert.equal(q.total, 1);
});
