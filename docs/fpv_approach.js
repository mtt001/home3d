import { findPath } from './fpv_path.js';
import { isSeatFurniture, seatPose } from './fpv_seats.js';

const MAX_PATH_ATTEMPTS = 3;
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
      // Come from the front (+Y for a plain chair, -Y for the others), then the sides,
      // then either rear corner. Derive the stations from furniture size.
      const front = item.category === 'chair' ? 1 : -1;
      add(0, front * (item.d / 2 + gap));
      add(-item.w / 2 - gap, 0, 1); add(item.w / 2 + gap, 0, 1);
      add(-item.w / 2 - gap * 0.7, -front * (item.d / 2 + gap * 0.7), 1);
      add(item.w / 2 + gap * 0.7, -front * (item.d / 2 + gap * 0.7), 1);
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

// Returns the sampled findPath waypoint array, or [] if no safe approach exists.
export function findSeatPath(nav, start, item, M) {
  if (!nav?.free || !start || !Number.isFinite(start.x) || !Number.isFinite(start.y) ||
      !isSeatFurniture(item) || !M || !Array.isArray(M.rooms)) return [];
  const pose = seatPose(item);
  if (!pose || !Number.isFinite(pose.height)) return [];
  const room = M.rooms.find(r => Array.isArray(r.points) && inside(item.x, item.y, r.points));
  const options = candidates(item, start, pose);
  let tried = 0;
  for (const goal of options) {
    if (tried >= MAX_PATH_ATTEMPTS) break;
    if (room && !inside(goal.x, goal.y, room.points)) continue;
    if (!nav.free(goal.x, goal.y)) continue;
    tried++;
    const path = findPath(nav, start, goal);
    if (path.length) return path;
  }
  return [];
}
