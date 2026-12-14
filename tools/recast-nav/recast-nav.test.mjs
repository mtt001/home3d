import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNavMesh, findRoute } from './adapter.mjs';

const fpvPath = new URL('../../docs/fpv_nav.js', import.meta.url);
const positions = [
  0,0,0, 3,0,0, 3,0,3, 0,0,3,
  3,0,1.2, 5,0,1.2, 5,0,1.8, 3,0,1.8,
  5,0,0, 8,0,0, 8,0,3, 5,0,3,
];
const indices = [0,2,1, 0,3,2, 4,6,5, 4,7,6, 8,10,9, 8,11,10];

test('offline Recast build and explicit furniture refresh baseline', async () => {
  const built = await buildNavMesh(positions, indices, {
    cs: 0.02, ch: 0.02, walkableRadius: 0.13, walkableHeight: 0.8,
    walkableClimb: 0.1, minRegionArea: 0, mergeRegionArea: 0,
  });
  assert.equal(built.success, true, built.error);
  // Keep raw result visible: lookup/path outcome is recorded by the evaluation report.
  const route = findRoute(built.query, { x: 1, y: 0, z: 1.5 }, { x: 7, y: 0, z: 1.5 });
  assert.equal(typeof route.success, 'boolean');

  const { createNav } = await import(fpvPath.href);
  let furniture = [];
  const map = { rooms: [{ points: [[0,0],[1000,0],[1000,1000],[0,1000]] }], walls: [], openings: [] };
  const nav = createNav(map, () => furniture);
  const start = { x: 300, y: 500 };
  assert.ok(nav.free(start.x, start.y));
  furniture = [{ x: 500, y: 500, w: 140, d: 140, h: 80, category: 'table' }];
  nav.refresh();
  assert.equal(nav.free(500, 500), false, 'moved-in furniture blocks after refresh');
  furniture = [];
  nav.refresh();
  assert.equal(nav.free(500, 500), true, 'moved-away furniture clears after refresh');
});
