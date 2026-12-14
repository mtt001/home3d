// Room-to-room dog guide routes, in the apartment plan's centimetre space.
import { findMapPath } from './fpv_map_path.js';

const CELL = 8;
const FINE_CELL = 1;
const MAX_ROUTE_ATTEMPTS = 48;
const LINK_SAMPLE_STEP = 2;

function inside(x, y, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function roomFor(room, M) {
  if (typeof room === 'string') return (M?.rooms || []).find(r => r.name === room);
  if (Number.isInteger(room)) return M?.rooms?.[room];
  return room;
}

function roomCandidates(nav, room, start) {
  const points = room?.points;
  if (!Array.isArray(points) || points.length < 3) return [];
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const center = points.reduce((sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length], [0, 0]);
  const step = room.name === '凸窗' ? FINE_CELL : CELL;
  const candidates = [];
  for (let y = Math.ceil(Math.min(...ys) / step) * step; y <= Math.max(...ys); y += step) {
    for (let x = Math.ceil(Math.min(...xs) / step) * step; x <= Math.max(...xs); x += step) {
      const p = { x, y };
      if (inside(p.x, p.y, points) && nav.free(p.x, p.y)) candidates.push(p);
    }
  }
  // Try central floor first; planGuide caps route searches for blocked rooms.
  candidates.sort((a, b) => Math.hypot(a.x - center[0], a.y - center[1]) - Math.hypot(b.x - center[0], b.y - center[1]) ||
    Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y));
  return candidates;
}

function linkClear(nav, a, b) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(length / LINK_SAMPLE_STEP));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!nav.free(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

/** Return a safe route excluding start and ending inside room.points; [] means unreachable. */
export function planGuide(nav, start, room, M) {
  const targetRoom = roomFor(room, M);
  if (!nav?.free || !start || !Number.isFinite(start.x) || !Number.isFinite(start.y) || !targetRoom) return [];
  const candidates = roomCandidates(nav, targetRoom, start);
  for (const goal of candidates.slice(0, MAX_ROUTE_ATTEMPTS)) {
    if (goal.x === start.x && goal.y === start.y) continue;
    const route = findMapPath(nav, start, goal, M);
    if (route.length && route.at(-1).x === goal.x && route.at(-1).y === goal.y &&
        inside(goal.x, goal.y, targetRoom.points) &&
        route.every((point, index) => linkClear(nav, index ? route[index - 1] : start, point))) return route;
  }
  return [];
}
