import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createNav } from '../docs/fpv_nav.js';
import { findMapPath } from '../docs/fpv_map_path.js';

const map = { rooms: [{ name: 'room', points: [[0,0],[320,0],[320,240],[0,240]] }], walls: [], openings: [] };
const navFor = (furniture = []) => createNav(map, () => furniture);
function inside(p, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > p.y) !== (yj > p.y) && p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function assertSegmentsFree(nav, route, start = null) {
  const points = start ? [start, ...route] : route;
  for (let i = 0; i < points.length; i++) {
    assert.ok(nav.free(points[i].x, points[i].y), `waypoint ${i} must be standable`);
    if (!i) continue;
    const a = points[i - 1], b = points[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      assert.ok(nav.free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t), `segment ${i - 1}->${i} must be clear`);
    }
  }
}

test('precise reachable goals and same-point clicks are returned exactly', () => {
  const nav = navFor(), start = { x: 40, y: 40 }, goal = { x: 73.25, y: 51.5 };
  assert.deepEqual(findMapPath(nav, start, goal, map).at(-1), goal);
  assert.deepEqual(findMapPath(nav, goal, goal, map), [goal]);
});

test('blocked furniture clicks snap to a reachable point in the same room', () => {
  const nav = navFor([{ x: 160, y: 120, w: 80, d: 80, h: 90, category: 'table' }]);
  const route = findMapPath(nav, { x: 40, y: 120 }, { x: 160, y: 120 }, map);
  assert.ok(route.length);
  assert.notDeepEqual(route.at(-1), { x: 160, y: 120 });
  assert.ok(nav.free(route.at(-1).x, route.at(-1).y));
  assertSegmentsFree(nav, route, { x: 40, y: 120 });
  for (let i = 1; i < route.length; i++) assert.notDeepEqual(route[i], route[i - 1], 'consecutive waypoints must differ');
});

test('off-grid repeated-click origins seed fallback from a visible free grid without corner cutting', () => {
  const near = (a, b) => Math.abs(a - b) < 0.01;
  const onStartCorridor = (x, y) => near(x + y, 8) && x >= 0 && x <= 4 && y >= 4 && y <= 8;
  // (8,8), the rounded origin cell, is an isolated free cell. The visible
  // alternative seed (0,8) leads around the L-shaped route to the target.
  const nav = { free: (x, y) => (near(x, 4) && near(y, 4)) || (near(x, 8) && near(y, 8)) ||
    onStartCorridor(x, y) || (near(x, 0) && y >= 8 && y <= 120) || (near(y, 120) && x >= 0 && x <= 120) };
  const route = findMapPath(nav, { x: 4, y: 4 }, { x: 120, y: 120 }, map);
  assert.ok(route.length);
  assert.equal(route[0].x, 0, 'fallback must seed from the visible free grid, not isolated rounded origin');
  assert.equal(route[0].y, 8);
  assertSegmentsFree(nav, route, { x: 4, y: 4 });
  // The nearest seed is diagonal to rounded origin (0,0); both corner cells
  // are blocked, so this variant must not seed through the diagonal.
  const cornerBlocked = { free: (x, y) => (x === 0 && y === 0) || (x === 8 && y === 8) || (x >= 16 && x <= 160 && y >= 16 && y <= 160) };
  assert.deepEqual(findMapPath(cornerBlocked, { x: 0, y: 0 }, { x: 120, y: 120 }, map), []);
});

test('same-room isolated free target falls back to the nearest reachable point', () => {
  const divided = { rooms: [{ name: 'one room', points: [[0,0],[320,0],[320,240],[0,240]] }], walls: [{ x0: 160, y0: 0, x1: 160, y1: 240, t: 8 }], openings: [] };
  const nav = createNav(divided);
  const route = findMapPath(nav, { x: 64, y: 120 }, { x: 256, y: 120 }, divided);
  assert.ok(route.length, 'isolated free point should return closest point in the reachable component');
  assert.ok(route.at(-1).x < 160);
  assertSegmentsFree(nav, route, { x: 64, y: 120 });
});

test('wall barriers stop the route at the nearest reachable point', () => {
  const divided = { rooms: [{ points: [[0,0],[320,0],[320,240],[0,240]] }], walls: [{ x0: 160, y0: 0, x1: 160, y1: 240, t: 8 }], openings: [] };
  const nav = createNav(divided);
  const route = findMapPath(nav, { x: 64, y: 120 }, { x: 256, y: 120 }, divided);
  assert.ok(route.length);
  assert.ok(route.at(-1).x < 160, 'endpoint stays on the origin side of the wall');
  assertSegmentsFree(nav, route, { x: 64, y: 120 });
});

test('diagonal steps cannot cut a blocked corner', () => {
  const nav = { free: (x, y) => (x === 0 && y === 0) || (x === 8 && y === 8) };
  assert.deepEqual(findMapPath(nav, { x: 0, y: 0 }, { x: 8, y: 8 }, map), []);
});

test('model routes end inside each reachable room and remain clear segment by segment', async () => {
  const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
  const nav = createNav(model, () => model.furniture);
  const spawn = nav.spawn(), outside = [], unreachable = [];
  for (const room of model.rooms) {
    const target = room.points.reduce((c, p) => [c[0] + p[0] / room.points.length, c[1] + p[1] / room.points.length], [0, 0]);
    const route = findMapPath(nav, spawn, { x: target[0], y: target[1] }, model);
    if (!route.length) unreachable.push(room.name);
    else {
      assertSegmentsFree(nav, route, spawn);
      if (!inside(route.at(-1), room.points)) outside.push({ room: room.name, endpoint: route.at(-1) });
    }
  }
  assert.deepEqual(unreachable, [], `no reachable endpoint from model spawn ${JSON.stringify(spawn)}: ${unreachable.join(', ')}`);
  assert.deepEqual(outside.filter(item => item.room !== '凸窗'), [], `reachable room endpoints must be inside their room`);
  assert.ok(outside.some(item => item.room === '凸窗'), `凸窗 must report blocked access if its nearest reachable endpoint is outside: ${JSON.stringify(outside)}`);
  assert.ok(model.furniture.some(f => f.id === '臥室1-2' && f.x === 163 && f.y === -36 && f.w === 125 && f.d === 50),
    '凸窗 blockage evidence is the 125x50 cm study desk at (163,-36) beside the bay-window walls');
});
