import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { measure, formatMeasure, snapPoint, snapToModel, buildSnapCandidates } from './plan_measure.js';

const model = JSON.parse(await readFile(new URL('./model.json', import.meta.url), 'utf8'));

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

test('model snap uses the finite inside face and resolves an inside corner', () => {
  const m = { walls: [
    { x0: 0, y0: 0, x1: 100, y1: 0, t: 20 },
    { x0: 100, y0: 0, x1: 100, y1: 100, t: 20 }
  ], openings: [], rooms: [{ points: [[0, 0], [100, 0], [100, 100], [0, 100]] }] };
  assert.deepEqual(snapToModel({ x: 48, y: 11 }, m), { x: 48, y: 10, snapped: true, kind: '牆面' });
  assert.deepEqual(snapToModel({ x: 89, y: 10 }, m), { x: 90, y: 10, snapped: true, kind: '牆角' });
  assert.equal(snapToModel({ x: 120, y: 0 }, m).snapped, false, 'projection must not extend past the wall');
});

test('model opening ends take priority and windows are distinguished', () => {
  const entry = model.openings.find(o => o.name === '大門');
  const doorHit = snapToModel({ x: 945.2, y: entry.y0 + 1 }, model);
  assert.equal(doorHit.kind, '門邊');
  assert.equal(Math.round(measure(doorHit, snapToModel({ x: 945.2, y: entry.y1 - 1 }, model)).d), 78);
  const window = model.openings.find(o => o.name === '和室窗（推估）');
  const windowHit = snapToModel({ x: window.x0 + 2, y: window.y0 + 7 }, model);
  assert.equal(windowHit.kind, '窗邊');
});

test('actual model corridor pass-through is about 133 cm and free points stay unsnapped', () => {
  const a = snapToModel({ x: 400, y: 379.8 }, model);
  const b = snapToModel({ x: 400, y: 513.3 }, model);
  assert.equal(a.snapped, false); assert.equal(b.snapped, false);
  assert.ok(Math.abs(measure(a, b).d - 133) <= 1, `${measure(a, b).d} cm`);
});

test('actual kitchen back-door and bedroom-door openings use their model endpoints', () => {
  const rearDoor = model.openings.find(o => o.name === '廚房後門（往後陽台）');
  const bedroomDoor = model.openings.find(o => o.name === '臥室1門');
  const width = o => Math.hypot(o.x1 - o.x0, o.y1 - o.y0);
  assert.ok(Math.abs(width(rearDoor) - 76) <= 1);
  assert.equal(Math.round(width(bedroomDoor)), 84);
});
