// Map-click routing for FPV, using the same 8 cm collision grid as fpv_path.js.
import { findPath } from './fpv_path.js';

const CELL = 8;
const DIRECTIONS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const key = (x, y) => `${x},${y}`;
const point = (x, y) => ({ x: x * CELL, y: y * CELL });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function inside(x, y, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function roomIndex(M, p) { return (M?.rooms || []).findIndex(r => inside(p.x, p.y, r.points || [])); }
function clear(nav, a, b) {
  const n = Math.max(1, Math.ceil(distance(a, b) / 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!nav.free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

// Single-source flood is only used when the normal A* route cannot reach a
// clicked point. It finds the nearest reachable standable cell without trying
// A* separately for dozens of nearby snap candidates.
function nearestReachable(nav, start, goal, M) {
  const sx = Math.round(start.x / CELL), sy = Math.round(start.y / CELL);
  const origin = point(sx, sy);
  if (!nav.free(origin.x, origin.y) || !clear(nav, start, origin)) return [];
  const startKey = key(sx, sy), queue = [{ x: sx, y: sy }], came = new Map([[startKey, null]]);
  const targetRoom = roomIndex(M, goal);
  let best = null, bestRoom = false, bestDistance = Infinity;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head], curKey = key(cur.x, cur.y), p = point(cur.x, cur.y);
    const sameRoom = targetRoom >= 0 && roomIndex(M, p) === targetRoom;
    const d = distance(p, goal);
    if ((targetRoom < 0 || sameRoom || !bestRoom) && (sameRoom !== bestRoom ? sameRoom : d < bestDistance)) {
      best = curKey; bestRoom = sameRoom; bestDistance = d;
    }
    for (const [dx, dy] of DIRECTIONS) {
      const x = cur.x + dx, y = cur.y + dy, k = key(x, y);
      if (came.has(k)) continue;
      const next = point(x, y);
      if (!nav.free(next.x, next.y)) continue;
      if (dx && dy && (!nav.free(cur.x * CELL + dx * CELL, cur.y * CELL) || !nav.free(cur.x * CELL, cur.y * CELL + dy * CELL))) continue;
      if (!clear(nav, p, next)) continue;
      came.set(k, curKey); queue.push({ x, y });
    }
  }
  if (!best) return [];
  const route = [];
  for (let at = best; at !== startKey; at = came.get(at)) {
    const [x, y] = at.split(',').map(Number); route.push(point(x, y));
  }
  route.reverse();
  return route;
}

function nearestFreeCell(nav, goal, M) {
  const gx = Math.round(goal.x / CELL), gy = Math.round(goal.y / CELL);
  const targetRoom = roomIndex(M, goal);
  let best = null, bestDistance = Infinity, bestSameRoom = false;
  for (let y = gy - 20; y <= gy + 20; y++) for (let x = gx - 20; x <= gx + 20; x++) {
    const p = point(x, y), d = distance(p, goal);
    if (!nav.free(p.x, p.y)) continue;
    const sameRoom = targetRoom >= 0 && roomIndex(M, p) === targetRoom;
    if ((sameRoom && !bestSameRoom) || (sameRoom === bestSameRoom && d < bestDistance)) {
      best = p; bestDistance = d; bestSameRoom = sameRoom;
    }
  }
  return best;
}

export function findMapPath(nav, start, goal, M) {
  if (!nav?.free || !start || !goal || !Number.isFinite(start.x) || !Number.isFinite(start.y) ||
      !Number.isFinite(goal.x) || !Number.isFinite(goal.y)) return [];
  if (start.x === goal.x && start.y === goal.y && nav.free(goal.x, goal.y)) return [{ x: goal.x, y: goal.y }];
  if (nav.free(goal.x, goal.y) && clear(nav, start, goal)) return [{ x: goal.x, y: goal.y }];

  if (nav.free(goal.x, goal.y)) {
    const route = findPath(nav, start, goal);
    if (route.length && clear(nav, route.at(-1), goal)) return [...route, { x: goal.x, y: goal.y }];
    // The requested point may be free but outside A*'s small grid snap range.
    const fallback = nearestReachable(nav, start, goal, M);
    if (fallback.length && clear(nav, fallback.at(-1), goal)) return [...fallback, { x: goal.x, y: goal.y }];
    return [];
  }
  const candidate = nearestFreeCell(nav, goal, M);
  if (candidate) {
    const route = findPath(nav, start, candidate);
    if (route.length) return route;
  }
  return nearestReachable(nav, start, goal, M);
}
