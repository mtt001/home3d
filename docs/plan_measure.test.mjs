import test from 'node:test';
import assert from 'node:assert/strict';
import { measure, formatMeasure, snapPoint } from './plan_measure.js';

test('distance and axis components', () => {
  const m = measure({ x: 0, y: 0 }, { x: 300, y: 400 });
  assert.equal(m.d, 500); assert.equal(m.dx, 300); assert.equal(m.dy, 400);
  assert.equal(formatMeasure(m), '500 cm（↔ 300・↕ 400）');
});

test('axis-aligned measurement shows a single number', () => {
  assert.equal(formatMeasure(measure({ x: 10, y: 5 }, { x: 88, y: 5 })), '78 cm');
});

test('snaps to the nearest wall corner within the radius only', () => {
  const corners = [{ x: 100, y: 100 }, { x: 110, y: 100 }];
  assert.deepEqual(snapPoint({ x: 107, y: 103 }, corners), { x: 110, y: 100, snapped: true });
  assert.deepEqual(snapPoint({ x: 150, y: 150 }, corners), { x: 150, y: 150, snapped: false });
});
