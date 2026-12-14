import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNavMesh, findRoute } from './adapter.mjs';

// Shared plan: 300x300 cm rooms joined by a 200x60 cm passage. The moved
// 60x40 cm table fills the passage cross-section and disconnects the floor.
const floorQuads = blocked => [
  [[0,0],[300,0],[300,300],[0,300]],
  ...(blocked
    ? [ [[300,120],[380,120],[380,180],[300,180]], [[420,120],[500,120],[500,180],[420,180]] ]
    : [ [[300,120],[500,120],[500,180],[300,180]] ]),
  [[500,0],[800,0],[800,300],[500,300]],
];
function meshInput(blocked) {
  const positions = [], indices = [];
  for (const quad of floorQuads(blocked)) {
    const base = positions.length / 3;
    for (const [x, z] of quad) positions.push(x / 100, 0, z / 100);
    indices.push(base,base+2,base+1, base,base+3,base+2);
  }
  return { positions, indices };
}
const config = {
  cs: 0.02, ch: 0.02,
  // Recast source converts these voxel counts to world units via ch/cs.
  walkableRadius: 7, walkableHeight: 40, walkableClimb: 5,
  minRegionArea: 0, mergeRegionArea: 0,
};
const start = { x: 1, y: 0, z: 1.5 };
const end = { x: 7, y: 0, z: 1.5 };

async function recast(blocked) {
  const { positions, indices } = meshInput(blocked);
  return buildNavMesh(positions, indices, config);
}

test('offline corridor route, moved furniture rebuild, and same-size FPV baseline', async () => {
  const open = await recast(false);
  assert.equal(open.success, true, open.error);
  assert.ok(open.polygonCount > 0, 'generated navmesh must contain polygons');
  const openRoute = findRoute(open.query, start, end);
  assert.equal(openRoute.success, true, JSON.stringify(openRoute.error));
  assert.equal(openRoute.complete, true, `route must reach endpoint: ${JSON.stringify(openRoute.path)}`);

  const blocked = await recast(true);
  assert.equal(blocked.success, true, blocked.error);
  assert.ok(blocked.polygonCount > 0, 'blocked fixture still has navigable polygons on both sides');
  const blockedRoute = findRoute(blocked.query, start, end);
  assert.equal(blockedRoute.complete, false, 'full-width furniture must prevent reaching the opposite endpoint');
  assert.ok(blockedRoute.path.length > 0, 'blocked query should expose whether Detour returned a partial corridor');
  assert.ok(Math.abs(blockedRoute.path.at(-1).x - end.x) > 0.03, 'partial corridor endpoint must differ from requested endpoint');

  const cleared = await recast(false);
  assert.equal(cleared.success, true, cleared.error);
  const clearedRoute = findRoute(cleared.query, start, end);
  assert.equal(clearedRoute.success, true);
  assert.equal(clearedRoute.complete, true, 'removing furniture and rebuilding must restore full route');

  const { createNav } = await import(new URL('../../docs/fpv_nav.js', import.meta.url));
  let furniture = [];
  const map = { rooms: [{ points: [[0,0],[300,0],[300,120],[500,120],[500,0],[800,0],[800,300],[500,300],[500,180],[300,180],[300,300],[0,300]] }], walls: [], openings: [] };
  const nav = createNav(map, () => furniture);
  assert.ok(nav.free(100, 150));
  assert.ok(nav.free(700, 150));
  assert.equal(nav.move({ x: 100, y: 150 }, 600, 0).x, 700, 'FPV traverses same open dimensions');
  furniture = [{ x: 400, y: 150, w: 60, d: 40, h: 80, category: 'table' }];
  nav.refresh();
  assert.equal(nav.move({ x: 100, y: 150 }, 600, 0).x < 700, true, 'FPV blocks at moved furniture after refresh');
  furniture = [];
  nav.refresh();
  assert.equal(nav.move({ x: 100, y: 150 }, 600, 0).x, 700, 'FPV passage recovers after furniture removal and refresh');
});
