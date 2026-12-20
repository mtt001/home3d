// Where the indoor workout (avatar_exercise.js) can happen: a clear floor patch along the body for push-up and plank,
// plus room either side for jumping jacks. Plan coordinates in cm; yaw 0 faces -y and positive yaw turns right.
import { SPACE } from './avatar_exercise.js';
import * as Exercises from './avatar_exercise.js';
import * as RouteMotion from './fpv_route.js';

const forwardOf = (yaw) => ({ x: Math.sin(yaw), y: -Math.cos(yaw) });
const rightOf = (yaw) => ({ x: Math.cos(yaw), y: Math.sin(yaw) });

/** Check both edges of every row. A fixed stride used to miss the outer
 * ten centimetres at the front/right of the mat. Check corners first so a
 * rejected spot usually costs just one or two navigation queries. */
export function areaClear(free, x, y, yaw, space = SPACE, step = 10) {
  if (!(step > 0) || !Number.isFinite(step)) return false;
  const f = forwardOf(yaw), r = rightOf(yaw);
  const sample = (a, b) => free(x + f.x*a + r.x*b, y + f.y*a + r.y*b);
  const {behind, ahead, half} = space;
  if (!sample(0,0) || !sample(ahead,half) || !sample(ahead,-half) ||
      !sample(-behind,half) || !sample(-behind,-half)) return false;
  // Outstretched arms reach farther than the mat during a jumping jack.
  // Test the shoulder line, not a needlessly wide 2.2 m corridor.
  if (space === SPACE) {
    const {hipF, shoulderS, arm} = Exercises.DIMS;
    const width = shoulderS + arm;
    for (const side of [-1, 1]) {
      if (!sample(hipF+1, side*width)) return false;
      for (let b=half; b<width; b+=step) if (!sample(hipF+1, side*b)) return false;
    }
  }
  const rows = Math.max(1, Math.ceil((ahead + behind) / step));
  const cols = Math.max(1, Math.ceil(half / step));
  for (let i=0; i<=rows; i++) {
    const a = -behind + (ahead+behind) * i / rows;
    for (let j=-cols; j<=cols; j++) {
      if (!sample(a, half*j/cols)) return false;
    }
  }
  return true;
}

/** A stalled or hidden rig must never begin a push-up facing the old wall. */
export function alignWorkout(yaw, body, target, dt) {
  const turn = RouteMotion.turnTo?.(yaw, body, target, dt);
  if (!turn) return {yaw:target, bodyYaw:target, ready:true};
  const error = Math.atan2(Math.sin(target-turn.yaw), Math.cos(target-turn.yaw));
  return {...turn, ready:Math.abs(error) < .018 && turn.gap < .035};
}

/**
 * Open spots for a workout, nearest first: the current spot (facing as he is, then turned), then rings around it.
 * Returns up to `limit` { x, y, yaw, distance }; an empty list means no clear patch within `maxRadius`.
 */
export function workoutSpots(free, x, y, yaw, { maxRadius = 420, ring = 30, limit = 12, space = SPACE } = {}) {
  const out = [];
  if (!(ring > 0) || !Number.isFinite(maxRadius) || limit <= 0) return out;
  const turns = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
  for (const turn of turns) if (areaClear(free, x, y, yaw + turn, space)) { out.push({ x, y, yaw: yaw + turn, distance: 0 }); return out; }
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
