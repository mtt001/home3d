import { canShift } from './life_pour.js';
import { feedShift } from './life_feed_handles.js';
import { onSofa, remoteRest, remoteClock } from './life_remote.js';
// Only Life owns these queues. Manual navigation, dog guides and workouts
// keep the FPV planner's original timing.
import { atCounter, coffeeGrip, cupRest } from './life_saucer.js';
import { findSeatPathSteps } from './fpv_approach.js';
import { seatPose } from './fpv_seats.js';
import { extendedLife, smooth } from './life_story.js';
export const transitions =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeBlend') !== 'classic';
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

// Test both the chord and its endpoints against the same swept footprint as
// FPV. Never trim a corner across a chair, doorway or a turn around a pier.
function free(nav, a, b, step = 1.5) {
  const n = Math.max(1, Math.ceil(distance(a, b) / step));
  for (let i = 1; i <= n; i++) {
    const p = mix(a, b, i / n);
    if (!nav.free(p.x, p.y)) return false;
  }
  return true;
}

export function approach(nav, start, path, yaw, seated) {
  if (!transitions || path.length < 3) return path;
  const pts = [start, ...path];
  // The route is already sampled every 4 cm. A tapered window produces a
  // tangent through each turn without shifting either navigation endpoint.
  const out = [start];
  for (let i = 1; i < pts.length - 1; i++) {
    const width = Math.min(i, pts.length - 1 - i, 6);
    const p = { x: 0, y: 0 };
    for (let j = -width; j <= width; j++) {
      const k = (width + 1 - Math.abs(j)) / (width + 1) ** 2;
      p.x += k * pts[i + j].x;
      p.y += k * pts[i + j].y;
    }
    // Keep a safe exit to the next unmodified sample even if we have to
    // fall back at the very next corner.
    out.push(
      distance(pts[i], p) > 0.025 && free(nav, out.at(-1), p) && free(nav, p, pts[i + 1]) ? p : pts[i],
    );
  }
  out.push(path.at(-1));
  // Align the last 40 cm of an approach with the counter. At a seat the
  // arrival tangent points toward the cushion, then the owner turns to sit.
  const n = out.length - 1,
    first = Math.max(0, n - 11),
    p = out[first],
    end = out[n],
    span = distance(p, end);
  if (span > 15) {
    const forward = seated ? -1 : 1;
    const control = {
      x: end.x - forward * Math.sin(yaw) * span * 0.4,
      y: end.y + forward * Math.cos(yaw) * span * 0.4,
    };
    const dot =
      ((end.x - p.x) * (end.x - control.x) + (end.y - p.y) * (end.y - control.y)) / (span * span * 0.4);
    if (dot > 0 && dot < 0.998) {
      const arc = [p];
      for (let i = first + 1; i < n; i++) {
        const u = (i - first) / (n - first);
        arc.push(mix(mix(p, control, u), mix(control, end, u), u));
      }
      arc.push(end);
      if (arc.slice(1).every((b, i) => free(nav, arc[i], b))) out.splice(first, arc.length, ...arc);
    }
  }
  const sampled = [];
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1],
      b = out[i],
      steps = Math.max(1, Math.ceil(distance(a, b) / 4));
    // A straight chord from the underlying 4 cm queue can just graze a
    // rotated furniture corner between samples. Try a tiny side step,
    // accepting only a pair of individually clear segments.
    if (distance(a, b) > 0.001 && !free(nav, a, b, 0.32)) {
      const d = distance(a, b),
        mid = mix(a, b, 0.5);
      const via = [0.55, -0.55, 1, -1, 1.8, -1.8]
        .map((k) => ({
          x: mid.x + ((b.y - a.y) * k) / d,
          y: mid.y - ((b.x - a.x) * k) / d,
        }))
        .find((q) => free(nav, a, q, 0.15) && free(nav, q, b, 0.15));
      if (via) {
        sampled.push(via, b);
        continue;
      }
    }
    for (let j = 1; j < steps; j++) sampled.push(mix(a, b, j / steps));
    sampled.push(b);
  }
  return sampled;
}

// Terminal braking must look past the 4 cm queue samples. Braking only on
// the final sample previously left the host moving at cruise speed to the seat.
export function travelSpeed(speed, p, path, dt) {
  let remaining = 0;
  for (const q of path) {
    remaining += distance(p, q);
    if (remaining >= 65) break;
    p = q;
  }
  return Math.min(path.pace ?? 139, speed + dt * 340, Math.max(4, Math.sqrt(2 * 215 * remaining)));
}

// Counter and tabletop grasp points in the avatar's frame (cm). The object
// stays at its support until the wrist gets there, then follows the palm.
const supports = {
  coffee: [null, [12, 41, 95]],
  read: [
    [-15, 17, 73],
    [15, 17, 73],
  ],
  brush: [
    [-14, 35, 90],
    [14, 34, 92],
  ],
  eat: [
    [-12, 20, 82],
    [12, 19, 82],
  ],
  cook: [[-19, 23, 99], null],
  feed: [null, [17 + feedShift[1][0], 19 - feedShift[1][1], 85]],
  // The wrist waits beside the parked can, on the side it grips from.
  balcony: [null, [10 + canShift[0], 27 - canShift[1], 90]],
  tv: [null, [22, 3, 62]],
};
// Reverse the lift from the current (possibly interrupted) bite. Keep the
// actual eating clock fixed so the wrist never jumps to another bite.
export const setDownTime = 0.58;
export function grasp(pose, side, goal) {
  const coffee = side && atCounter(pose);
  const remote = side && onSofa(pose);
  const start = remote ? remoteRest : coffee ? cupRest(pose) : pose.choreography && supports[pose.id]?.[side];
  if (!start) return null;
  let t = remote ? remoteClock(pose) : coffee ? coffeeGrip(pose) : pose.t - (pose.seat ? 0.72 : 0);
  if (pose.setDown != null) {
    t = Math.min(t, 1.55 - 0.93 * Math.min(1, pose.setDown / setDownTime));
  }
  // Raise the supporting hand during the last part of sitting. Finish at the same tray contact.
  const reach = pose.id === "eat" && !side ? smooth((t + .45) / 1.07) : smooth(t / 0.62),
    hold = smooth((t - 0.62) / 0.21),
    lift = smooth((t - 0.83) / 0.72);
  const aim = start.map((v, i) => v + (goal[i] - v) * lift);
  aim[2] += 3.5 * Math.sin(Math.PI * lift);
  // The wrist turns after the arm starts. The gaze already leads the reach
  // through the activity's head target.
  return { start, aim, reach, hold, lift, wrist: smooth((t - .09) / .62), grip: smooth((t - 0.45) / 0.32) };
}

// A tap used to offer an immediate sit anywhere inside a 240 cm radius,
// even beyond the rig's seated slide range. Preserve the explicit sit button
// while routing the last metres through the same planner as distant taps.
export function* seatApproachSteps(nav, start, item, model) {
  const aim = seatPose(item, 0, 0, start);
  if (!transitions || !aim) return null;
  const route = yield* findSeatPathSteps(nav, start, item, model);
  // Prefer an approach in front of the chair. When no path exists inside
  // the turn radius, the caller can still turn in place and sit.
  if (!route.length) return distance(start, aim) <= 72 ? null : [];
  const seat = seatPose(item, 0, 0, route.at(-1));
  if (!seat || distance(route.at(-1), seat) > 115) return [];
  return approach(nav, start, route, seat.yaw, true);
}

export function seatApproach(nav, start, item, model) {
  const steps = seatApproachSteps(nav, start, item, model);
  let step; do { step = steps.next(); } while (!step.done);
  return step.value;
}

// Advance a cooperative search for at most a small slice of the render frame.
export function advanceSeatSearch(steps, budget = 8, now = () => performance.now()) {
  const start = now();
  let result;
  do { result = steps.next(); } while (!result.done && now() - start < budget);
  return result;
}
