#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import { findMapPath } from '../docs/fpv_map_path.js';

test('minimap route excludes start and ends at the nearest reachable point for a blocked destination', () => {
  const nav = {
    free(x, y) {
      if (x < 0 || y < 0 || x > 80 || y > 80) return false;
      // A full barrier makes the requested side unreachable.
      return x < 32;
    },
  };
  const M = {rooms: [{name: '測試房', points: [[0, 0], [80, 0], [80, 80], [0, 80]]}]};
  const start = {x: 8, y: 40}, goal = {x: 72, y: 40};
  const route = findMapPath(nav, start, goal, M);
  assert.ok(route.length > 0, 'a connected goal should produce route points');
  assert.notDeepEqual(route[0], start, 'the returned route must not include its start');
  assert.ok(route.every(point => nav.free(point.x, point.y)), 'every route point must be walkable');
  assert.deepEqual(route.at(-1), {x: 24, y: 40}, 'route must stop at the nearest reachable cell beside the barrier');
});
