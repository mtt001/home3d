// Offline-only adapter. Positions are flat XYZ arrays in metres; no website imports.
import { init, NavMeshQuery } from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';

let initialized;
export async function buildNavMesh(positions, indices, config = {}) {
  initialized ??= init();
  await initialized;
  const result = generateSoloNavMesh(positions, indices, config);
  if (!result.success) return { success: false, error: result.error };
  return { success: true, navMesh: result.navMesh, query: new NavMeshQuery(result.navMesh) };
}

export function findRoute(query, start, end) {
  const a = query.findNearestPoly(start);
  const b = query.findNearestPoly(end);
  if (!a.success || !b.success || !a.nearestRef || !b.nearestRef) {
    return { success: false, reason: 'nearest-poly lookup failed', start: a, end: b };
  }
  const path = query.findPath(a.nearestRef, b.nearestRef, a.nearestPoint, b.nearestPoint);
  return { success: path.success, path };
}
