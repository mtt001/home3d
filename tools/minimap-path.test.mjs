import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createNav } from '../docs/fpv_nav.js';
import { findMapPath } from '../docs/fpv_map_path.js';

const map = { rooms: [{ name: 'room', points: [[0,0],[320,0],[320,240],[0,240]] }], walls: [], openings: [] };
const navFor = (furniture = []) => createNav(map, () => furniture);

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
  assert.ok(route.every(p => nav.free(p.x, p.y)));
});

test('wall barriers cannot be crossed and disconnected regions return no route', () => {
  const divided = { rooms: [{ points: [[0,0],[320,0],[320,240],[0,240]] }], walls: [{ x0: 160, y0: 0, x1: 160, y1: 240, t: 8 }], openings: [] };
  const nav = createNav(divided);
  assert.deepEqual(findMapPath(nav, { x: 64, y: 120 }, { x: 256, y: 120 }, divided), []);
});

test('diagonal steps cannot cut a blocked corner', () => {
  const nav = { free: (x, y) => (x === 0 && y === 0) || (x === 8 && y === 8) };
  assert.deepEqual(findMapPath(nav, { x: 0, y: 0 }, { x: 8, y: 8 }, map), []);
});

test('initial model spawn can reach a standable point in every room', async () => {
  const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
  const nav = createNav(model, () => model.furniture);
  const spawn = nav.spawn(), failures = [];
  for (const room of model.rooms) {
    const target = room.points.reduce((c, p) => [c[0] + p[0] / room.points.length, c[1] + p[1] / room.points.length], [0, 0]);
    const route = findMapPath(nav, spawn, { x: target[0], y: target[1] }, model);
    if (!route.length) failures.push(room.name);
    else assert.ok(nav.free(route.at(-1).x, route.at(-1).y), `${room.name} endpoint must be standable`);
  }
  assert.deepEqual(failures, [], `unreachable model rooms from spawn ${JSON.stringify(spawn)}: ${failures.join(', ')}`);
});
