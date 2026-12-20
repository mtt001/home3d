// Map-click routing for FPV, using the same 8 cm collision grid as fpv_path.js.
import { findPath } from './fpv_path.js';

const CELL = 8;
const MAX_SEARCH_NODES = 18000;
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
  if (nav.clearsFurniture?.(a, b) === false) return false;
  const n = Math.max(1, Math.ceil(distance(a, b) / 2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (!nav.free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}
function noCornerCut(nav, a, b) {
  const ax = Math.round(a.x / CELL), ay = Math.round(a.y / CELL);
  const bx = Math.round(b.x / CELL), by = Math.round(b.y / CELL);
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
  let px = ax, py = ay;
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = Math.round(ax + (bx - ax) * t), y = Math.round(ay + (by - ay) * t);
    if (x !== px && y !== py &&
        (!nav.free(x * CELL, py * CELL) || !nav.free(px * CELL, y * CELL))) return false;
    px = x; py = y;
  }
  return true;
}
function appendUnique(out, p) {
  const last = out.at(-1);
  if (!last || last.x !== p.x || last.y !== p.y) out.push({ x: p.x, y: p.y });
}
function withoutStart(path, start) {
  const out = [];
  for (const p of path) if (p.x !== start.x || p.y !== start.y) appendUnique(out, p);
  return out;
}

// Multi-source flood is only used when the normal A* route cannot reach a
// clicked point. It finds the nearest reachable standable cell without trying
// A* separately for dozens of nearby snap candidates.
function nearestReachable(nav, start, goal, M) {
  const sx = Math.round(start.x / CELL), sy = Math.round(start.y / CELL);
  const seeds = [];
  // Repeated clicks leave the avatar between grid cells. Seed from the
  // nearest visible free cells, checking the diagonal corner at the origin.
  for (let y = sy - 2; y <= sy + 2; y++) for (let x = sx - 2; x <= sx + 2; x++) {
    const p = point(x, y);
    if (distance(start, p) <= 15 && nav.free(p.x, p.y) && clear(nav, start, p) && noCornerCut(nav, start, p)) seeds.push({ x, y });
  }
  seeds.sort((a, b) => distance(point(a.x, a.y), start) - distance(point(b.x, b.y), start));
  if (!seeds.length) return [];
  const queue = [...seeds], came = new Map(seeds.map(p => [key(p.x, p.y), null]));
  const targetRoom = roomIndex(M, goal);
  let best = null, bestRoom = false, bestDistance = Infinity;
  for (let head = 0; head < queue.length && came.size < MAX_SEARCH_NODES; head++) {
    const cur = queue[head], curKey = key(cur.x, cur.y), p = point(cur.x, cur.y);
    const sameRoom = targetRoom >= 0 && roomIndex(M, p) === targetRoom;
    const d = distance(p, goal);
    if ((targetRoom < 0 || sameRoom || !bestRoom) && (sameRoom !== bestRoom ? sameRoom : d < bestDistance)) {
      best = curKey; bestRoom = sameRoom; bestDistance = d;
    }
    for (const [dx, dy] of DIRECTIONS) {
      const x = cur.x + dx, y = cur.y + dy, k = key(x, y);
      if (came.has(k)) continue;
      if (came.size >= MAX_SEARCH_NODES) break;
      const next = point(x, y);
      if (!nav.free(next.x, next.y)) continue;
      if (dx && dy && (!nav.free(cur.x * CELL + dx * CELL, cur.y * CELL) || !nav.free(cur.x * CELL, cur.y * CELL + dy * CELL))) continue;
      if (!clear(nav, p, next)) continue;
      came.set(k, curKey); queue.push({ x, y });
    }
  }
  if (!best) return [];
  const route = [];
  for (let at = best; at !== null; at = came.get(at)) {
    const [x, y] = at.split(',').map(Number); route.push(point(x, y));
  }
  route.reverse();
  return route;
}

function nearestFreeCell(nav, goal, M) {
  const gx = Math.round(goal.x / CELL), gy = Math.round(goal.y / CELL);
  const targetRoom = roomIndex(M, goal);
  let best = null, bestDistance = Infinity;
  for (let y = gy - 20; y <= gy + 20; y++) for (let x = gx - 20; x <= gx + 20; x++) {
    const p = point(x, y), d = distance(p, goal);
    if (!nav.free(p.x, p.y)) continue;
    // A blocked click must not snap through a wall into an adjacent room.
    if (targetRoom >= 0 && roomIndex(M, p) !== targetRoom) continue;
    if (d < bestDistance) { best = p; bestDistance = d; }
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
    if (route.length && clear(nav, route.at(-1), goal)) {
      const out = [];
      for (const p of route) appendUnique(out, p);
      appendUnique(out, goal);
      return out;
    }
    // The requested point may be free but outside A*'s small grid snap range.
    const fallback = nearestReachable(nav, start, goal, M);
    if (fallback.length && clear(nav, fallback.at(-1), goal)) {
      const out = [];
      for (const p of fallback) appendUnique(out, p);
      appendUnique(out, goal);
      return out;
    }
    return withoutStart(fallback, start);
  }
  const candidate = nearestFreeCell(nav, goal, M);
  if (candidate) {
    const route = findPath(nav, start, candidate);
    if (route.length) return route;
  }
  return withoutStart(nearestReachable(nav, start, goal, M), start);
}
