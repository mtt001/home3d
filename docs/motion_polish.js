/**
 * Small allocation-free motion helpers shared by the dog and avatar rigs:
 * critically/under-damped springs, bounded look-at, and a lead/lag gaze split.
 * Pure maths, no THREE dependency, so the same code is unit-tested in node.
 */
export const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Mutable spring {x, v}. Semi-implicit Euler with sub-steps keeps it stable at any frame rate. */
export function makeSpring(x = 0) { return { x, v: 0 }; }

/** Advance a spring toward `target`. omega = natural angular frequency (rad/s), zeta = damping ratio. */
export function stepSpring(s, target, dt, omega, zeta) {
  if (!(dt > 0)) return s.x;
  const n = Math.max(1, Math.ceil(dt * omega / 0.5));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (omega * omega * (target - s.x) - 2 * zeta * omega * s.v) * h;
    s.x += s.v * h;
  }
  return s.x;
}

/** Bounded look-at: yaw/pitch toward a point, in the looker's local frame (x forward, z left, y up). */
export function lookAngles(localForward, localLeft, dy, maxYaw, maxPitch) {
  const dist = Math.hypot(localForward, localLeft);
  const yaw = clampTo(Math.atan2(localLeft, localForward), -maxYaw, maxYaw);
  const pitch = clampTo(Math.atan2(dy, Math.max(1, dist)), -maxPitch, maxPitch);
  return { yaw, pitch };
}

/**
 * Gaze split: the head leads, the neck follows a beat later and the torso only
 * joins for large angles. Each stage is its own spring, so a fast glance never
 * moves everything at once.
 */
export function makeGaze() {
  return { head: makeSpring(), neck: makeSpring(), torso: makeSpring(), headP: makeSpring(), neckP: makeSpring() };
}
export function stepGaze(g, yaw, pitch, dt) {
  const share = Math.max(0, Math.abs(yaw) - 0.35) * Math.sign(yaw);   // torso takes the part beyond ~20 degrees
  stepSpring(g.head, yaw * 0.65, dt, 16, 0.85);
  stepSpring(g.neck, yaw * 0.35, dt, 9, 0.95);
  stepSpring(g.torso, share * 0.35, dt, 5, 1);
  stepSpring(g.headP, pitch * 0.6, dt, 15, 0.85);
  stepSpring(g.neckP, pitch * 0.4, dt, 9, 0.95);
  return g;
}

/** Slow, smooth pseudo-noise in [-1, 1] (sum of incommensurate sines). */
export const drift = (t, seed = 0) =>
  (Math.sin(t * 0.91 + seed * 7.3) * 0.5 + Math.sin(t * 1.73 + seed * 3.1) * 0.3 + Math.sin(t * 0.37 + seed * 11.7) * 0.2);

// Shared fallback for the owner and dog motion layers.
export const expressive = new URLSearchParams(globalThis.location?.search).get('motion') !== 'basic';
