// Offline-only adapter. Positions are flat XYZ arrays in metres; no website imports.
import { init, NavMeshQuery } from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';

let initialized;
export async function buildNavMesh(positions, indices, config = {}) {
  initialized ??= init();
  await initialized;
  const result = generateSoloNavMesh(positions, indices, config);
  if (!result.success) return { success: false, error: result.error };
  const navMesh = result.navMesh;
  const polygonCount = Array.from({ length: navMesh.getMaxTiles() }, (_, i) => navMesh.getTile(i).header()?.polyCount() ?? 0)
    .reduce((sum, count) => sum + count, 0);
  return { success: true, navMesh, query: new NavMeshQuery(navMesh), polygonCount };
}

// computePath may succeed with a partial corridor. complete is true only when
// its final straight-path point reaches the requested endpoint within tolerance.
export function findRoute(query, start, end, tolerance = 0.03) {
  const result = query.computePath(start, end);
  const last = result.path.at(-1);
  const complete = Boolean(result.success && last && Math.hypot(last.x - end.x, last.y - end.y, last.z - end.z) <= tolerance);
  return { ...result, complete };
}
