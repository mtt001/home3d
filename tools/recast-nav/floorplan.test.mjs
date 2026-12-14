import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createNav } from '../../docs/fpv_nav.js';
import { buildNavMesh, findRoute } from './adapter.mjs';

const model = JSON.parse(await readFile(new URL('../../docs/model.json', import.meta.url), 'utf8'));
const sampleStep = 4; // cm; matches FPV move() collision sampling step
const config = {
  cs: 0.02, ch: 0.02,
  // FPV free() already includes its 13 cm shoulder radius and wall clearance.
  // A zero Recast radius avoids inflating/eroding that sampled walkable space again.
  walkableRadius: 0, walkableHeight: 40, walkableClimb: 5,
  minRegionArea: 0, mergeRegionArea: 0,
};

function sampleFPV(nav) {
  const xs = model.rooms.flatMap(room => room.points.map(point => point[0]));
  const zs = model.rooms.flatMap(room => room.points.map(point => point[1]));
  const positions = [], indices = [];
  const minX = Math.floor(Math.min(...xs) / sampleStep) * sampleStep;
  const maxX = Math.max(...xs);
  const minZ = Math.floor(Math.min(...zs) / sampleStep) * sampleStep;
  const maxZ = Math.max(...zs);
  const half = sampleStep / 2;
  for (let z = minZ; z <= maxZ; z += sampleStep) {
    for (let x = minX; x <= maxX; x += sampleStep) {
      if (!nav.free(x, z)) continue;
      const base = positions.length / 3;
      positions.push(
        (x - half) / 100, 0, (z - half) / 100,
        (x + half) / 100, 0, (z - half) / 100,
        (x + half) / 100, 0, (z + half) / 100,
        (x - half) / 100, 0, (z + half) / 100,
      );
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  return { positions, indices };
}

async function buildFloorplan(nav) {
  const { positions, indices } = sampleFPV(nav);
  return buildNavMesh(positions, indices, config);
}

function route(mesh, start, end) {
  return findRoute(mesh.query,
    { x: start.x / 100, y: 0, z: start.y / 100 },
    { x: end[0] / 100, y: 0, z: end[1] / 100 }, 0.08);
}

function staysOnFPVWalkable(path, nav) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const distanceCm = Math.hypot((b.x - a.x) * 100, (b.z - a.z) * 100);
    const samples = Math.max(1, Math.ceil(distanceCm / 2));
    for (let j = 0; j <= samples; j++) {
      const t = j / samples;
      if (!nav.free((a.x + (b.x - a.x) * t) * 100,
        (a.z + (b.z - a.z) * t) * 100)) return false;
    }
  }
  return true;
}

test('C-house model floorplan routes follow FPV walkable samples and rebuild around furniture', async () => {
  let furniture = model.furniture;
  const nav = createNav(model, () => furniture);
  const start = nav.spawn();
  const bedroom1 = [188, 204];
  const tatami = [469, 184];
  assert.equal(nav.free(...bedroom1), true);
  assert.equal(nav.free(...tatami), true);

  const open = await buildFloorplan(nav);
  assert.equal(open.success, true, open.error);
  assert.ok(open.polygonCount > 0);
  for (const [name, target] of [['臥室1', bedroom1], ['和室', tatami]]) {
    const result = route(open, start, target);
    assert.equal(result.success, true, `${name}: ${JSON.stringify(result.error)}`);
    assert.equal(result.complete, true, `${name} route did not reach its target`);
    assert.equal(staysOnFPVWalkable(result.path, nav), true,
      `${name} route leaves FPV walkable cells or crosses a wall`);
  }

  furniture = [...model.furniture, {
    id: 'test-bedroom-door-blocker', category: 'storage',
    x: 288, y: 372, w: 120, d: 36, h: 90,
  }];
  nav.refresh();
  const blocked = await buildFloorplan(nav);
  assert.equal(blocked.success, true, blocked.error);
  const blockedRoute = route(blocked, start, bedroom1);
  assert.equal(blockedRoute.complete, false, 'door-blocking furniture must prevent full arrival');

  furniture = model.furniture;
  nav.refresh();
  const restored = await buildFloorplan(nav);
  assert.equal(restored.success, true, restored.error);
  const restoredRoute = route(restored, start, bedroom1);
  assert.equal(restoredRoute.complete, true, 'removing furniture and rebuilding must restore arrival');
});
