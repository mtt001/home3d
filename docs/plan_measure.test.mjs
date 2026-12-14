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

test('corridor points snap to the two sliding-door faces and measure 133.5 cm', () => {
  const a = snapToModel({ x: 400, y: 381 }, model);
  const b = snapToModel({ x: 400, y: 512 }, model);
  assert.deepEqual(a, { x: 400, y: 379.8, snapped: true, kind: '門邊' });
  assert.deepEqual(b, { x: 400, y: 513.3, snapped: true, kind: '門邊' });
  assert.ok(Math.abs(measure(a, b).d - 133.5) <= 0.01, `${measure(a, b).d} cm`);
});

test('opening endpoint snaps measure each modeled opening within 1 cm', () => {
  const cases = [
    ['大門', 78.4, '門邊'], ['浴廁門', 67, '門邊'],
    ['廚房後門（往後陽台）', 75, '門邊'], ['臥室1門', 84, '門邊'],
    ['浴廁窗', 84, '窗邊'], ['客廳臨街窗', 248.2, '窗邊'],
    ['後陽台外推窗＋採光罩', 388, '窗邊']
  ];
  for (const [name, expected, kind] of cases) {
    const o = model.openings.find(item => item.name === name);
    const dx = o.x1 - o.x0, dy = o.y1 - o.y0, len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len, thickness = o.t || 15;
    const inward = { x: dx / len, y: dy / len };
    const hit = (x, y, direction) => snapToModel({
      x: x + inward.x * direction + nx * thickness / 2 + 0.2,
      y: y + inward.y * direction + ny * thickness / 2 + 0.2
    }, model);
    const a = hit(o.x0, o.y0, 1), b = hit(o.x1, o.y1, -1);
    assert.equal(a.kind, kind, `${name} start: ${JSON.stringify(a)}`);
    assert.equal(b.kind, kind, `${name} end: ${JSON.stringify(b)}`);
    const reading = measure(a, b).d;
    assert.ok(Math.abs(reading - expected) <= 1, `${name}: ${a.x},${a.y} → ${b.x},${b.y} = ${reading} cm (expected ${expected})`);
  }
});

test('non-opening furniture and ordinary door swing clearance do not become opening snaps', () => {
  assert.equal(buildSnapCandidates({ walls: [], rooms: [], openings: [
    { type: 'cabinet', x0: 0, y0: 0, x1: 80, y1: 0 },
    { type: 'pier', x0: 0, y0: 20, x1: 20, y1: 20 }
  ] }).length, 0);
  const entry = model.openings.find(o => o.name === '大門');
  const free = snapToModel({ x: entry.x0 + 7, y: entry.y0 + 39 }, model);
  assert.notEqual(free.kind, '門邊');
});
