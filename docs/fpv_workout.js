// Where the indoor workout (avatar_exercise.js) can happen: a clear floor patch along the body for push-up and plank,
// plus room either side for jumping jacks. Plan coordinates in cm; yaw 0 faces -y and positive yaw turns right.
import { SPACE } from './avatar_exercise.js';

const forwardOf = (yaw) => ({ x: Math.sin(yaw), y: -Math.cos(yaw) });
const rightOf = (yaw) => ({ x: Math.cos(yaw), y: Math.sin(yaw) });

/** True when every sample of the patch (behind .. ahead along `yaw`, +-half across) is free floor according to `free(x, y)`. */
export function areaClear(free, x, y, yaw, space = SPACE, step = 15) {
  const f = forwardOf(yaw), r = rightOf(yaw);
  for (let a = -space.behind; a <= space.ahead + 1e-6; a += step) {
    for (let b = -space.half; b <= space.half + 1e-6; b += step) {
      if (!free(x + f.x * a + r.x * b, y + f.y * a + r.y * b)) return false;
    }
  }
  return true;
}

/**
 * Open spots for a workout, nearest first: the current spot (facing as he is, then turned), then rings around it.
 * Returns up to `limit` { x, y, yaw, distance }; an empty list means no clear patch within `maxRadius`.
 */
export function workoutSpots(free, x, y, yaw, { maxRadius = 420, ring = 30, limit = 12, space = SPACE } = {}) {
  const out = [];
  const turns = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
  for (const turn of turns) if (areaClear(free, x, y, yaw + turn, space)) { out.push({ x, y, yaw: yaw + turn, distance: 0 }); if (turn === 0) return out; break; }
  for (let radius = ring; radius <= maxRadius && out.length < limit; radius += ring) {
    const count = Math.max(8, Math.round(2 * Math.PI * radius / 40));
    for (let i = 0; i < count && out.length < limit; i++) {
      const angle = 2 * Math.PI * i / count, px = x + radius * Math.cos(angle), py = y + radius * Math.sin(angle);
      if (!free(px, py)) continue;
      // face along the longest clear run: try the four directions, keep the first that fits
      for (const turn of turns) if (areaClear(free, px, py, yaw + turn, space)) { out.push({ x: px, y: py, yaw: yaw + turn, distance: radius }); break; }
    }
  }
  return out;
}
