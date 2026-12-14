#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import { findMapPath } from '../docs/fpv_map_path.js';

test('minimap route excludes start, follows reachable nav cells, and returns empty for blocked destinations', () => {
  const nav = {
    free(x, y) {
      if (x < 0 || y < 0 || x > 80 || y > 80) return false;
      // A wall with a gap at the top, so the route must go around it.
      return !(x >= 32 && x <= 48 && y >= 16 && y <= 64);
    },
  };
  const M = {rooms: [{name: '測試房', points: [[0, 0], [80, 0], [80, 80], [0, 80]]}]};
  const start = {x: 8, y: 40}, goal = {x: 72, y: 40};
  const route = findMapPath(nav, start, goal, M);
  assert.ok(route.length > 0, 'a connected goal should produce route points');
  assert.notDeepEqual(route[0], start, 'the returned route must not include its start');
  assert.ok(route.every(point => nav.free(point.x, point.y)), 'every route point must be walkable');
  assert.ok(Math.hypot(route.at(-1).x - goal.x, route.at(-1).y - goal.y) <= 8, 'route must reach the goal cell');
  assert.deepEqual(findMapPath(nav, start, {x: 96, y: 40}, M), [], 'an unreachable goal should return an empty route');
});
