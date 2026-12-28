import { findPathSteps } from './fpv_path.js';
import { isSeatFurniture, seatPose } from './fpv_seats.js';

const MAX_PATH_ATTEMPTS = 4;
const CLEARANCE = 22;

function inside(x, y, points) {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

function candidates(item, start, pose) {
  const a = Number(item.angle) || 0, c = Math.cos(a), s = Math.sin(a);
  // Higher seats need a little more room for the standing approach.
  const gap = CLEARANCE + Math.max(0, Math.min(8, (pose.height - 40) * 0.12));
  const local = [];
  const add = (x, y, preference = 0) => local.push({ x, y, preference });
  switch (item.category) {
    case 'bed': case 'futon':
      // Long mattress sides, with three points along each side.
      for (const side of [-1, 1]) for (const along of [-0.28, 0, 0.28])
        add(side * (item.w / 2 + gap), along * item.d, side === 1 ? 0 : 1);
      break;
    case 'sofa':
      // The front is local +Y; also try both ends where the front is blocked.
      add(0, item.d / 2 + gap);
      add(-item.w / 2 - gap, 0, 1); add(item.w / 2 + gap, 0, 1);
      break;
    case 'daybed':
      // Its back is local +X, so approach the open -X side and the foot.
      add(-item.w / 2 - gap, 0); add(0, item.d / 2 + gap, 1);
      add(0, -item.d / 2 - gap, 1);
      break;
    default: {
      // The front (-Y for the ladder-back wood chair, +Y for the others) wherever he can stand there: from beside or
      // behind he would sit down through the backrest. Then its corners, the sides, the rear corners.
      const front = item.category === 'woodchair' ? -1 : 1;
      add(0, front * (item.d / 2 + gap));
      for (const side of [-1, 1]) {
        add(side * item.w * 0.3, front * (item.d / 2 + gap), 3);
        add(side * (item.w / 2 + gap * 0.5), front * (item.d / 2 + gap * 0.6), 6);
        add(side * (item.w / 2 + gap), 0, 20);
        add(side * (item.w / 2 + gap * 0.7), -front * (item.d / 2 + gap * 0.7), 40);
      }
    }
  }
  return local.map(p => ({
    x: item.x + c * p.x - s * p.y,
    y: item.y + s * p.x + c * p.y,
    preference: p.preference
  })).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((p, q) => Math.hypot(p.x - start.x, p.y - start.y) + p.preference * 18 -
      (Math.hypot(q.x - start.x, q.y - start.y) + q.preference * 18));
}

// A gap shut in by furniture (under the desk, behind a chair). A failed search to one
// walks the whole flat first, so it is left out before planning.
function shutIn(nav, goal, start, cells = 220, step = 8) {
  const seen = new Set(['0,0']), queue = [[0, 0]];
  while (queue.length) {
    const [i, j] = queue.pop();
    if (Math.hypot(goal.x + i * step - start.x, goal.y + j * step - start.y) < 12) return false;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const k = a + ',' + b;
      if (seen.has(k) || !nav.free(goal.x + a * step, goal.y + b * step)) continue;
      seen.add(k); queue.push([a, b]);
      if (seen.size >= cells) return false;
    }
  }
  return true;
}

// Returns the sampled findPath waypoint array, or [] if no safe approach exists.
export function* findSeatPathSteps(nav, start, item, M) {
  if (!nav?.free || !start || !Number.isFinite(start.x) || !Number.isFinite(start.y) ||
      !isSeatFurniture(item) || !M || !Array.isArray(M.rooms)) return [];
  const pose = seatPose(item);
  if (!pose || !Number.isFinite(pose.height)) return [];
  // All candidate routes share the same static room for this search.
  // Reuse exact collision samples, then discard them before furniture can move.
  const original = nav, samples = new Map();
  nav = { ...nav, free(x, y) {
    const key = x + ',' + y;
    if (!samples.has(key)) samples.set(key, original.free(x, y));
    return samples.get(key);
  } };
  const room = M.rooms.find(r => Array.isArray(r.points) && inside(item.x, item.y, r.points));
  const options = candidates(item, start, pose);
  let tried = 0;
  for (const goal of options) {
    yield;
    if (tried >= MAX_PATH_ATTEMPTS) break;
    if (room && !inside(goal.x, goal.y, room.points)) continue;
    if (!nav.free(goal.x, goal.y) || shutIn(nav, goal, start)) continue;
    tried++;
    const path = yield* findPathSteps(nav, start, goal);
    if (path.length) return path;
  }
  return [];
}

export function findSeatPath(nav, start, item, M) {
  const steps = findSeatPathSteps(nav, start, item, M);
  let step; do { step = steps.next(); } while (!step.done);
  return step.value;
}
