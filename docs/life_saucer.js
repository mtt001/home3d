// The coffee station is a standing counter. Other uses of the sip pose
// (portrait previews, free gestures) have no surface to put a cup on.
import { sipping } from './life_sip.js';
const enabled = sipping && new URLSearchParams(globalThis.location?.search).get('lifeSaucer') !== 'off';
export const atCounter = (pose) =>
  enabled &&
  pose?.id === 'coffee' &&
  pose.choreography &&
  (pose.itemId === '廚房-7' || pose.fromBrew && pose.itemId === '廚房-9') &&
  Number.isFinite(pose.height);
export const coffeeBeat = (pose) => pose.t % 10;
const CUP_DEPTH = 40; // room for the forearm to reach down without folding the wrist
export function cupRest(pose) {
  if(!pose.fromBrew)return [12,CUP_DEPTH,pose.height+6];
  // Counter-local mug centre, expressed in the standing owner's frame.
  const a=pose.anchor.angle||0,y=pose.yaw||0;
  const dx=pose.anchor.x-12*Math.cos(a)-20*Math.sin(a)-pose.end.x;
  const dz=pose.anchor.y+12*Math.sin(a)-20*Math.cos(a)-pose.end.y;
  const x=dx*Math.cos(y)+dz*Math.sin(y),z=-dx*Math.sin(y)+dz*Math.cos(y);
  // The handle faces the side he stands on, so the hand never crosses the filter.
  const turn=y-a-Math.PI;
  return [x+7*Math.cos(turn),-z+7*Math.sin(turn),pose.height+5];
}

// Reuse the pickup path in reverse, slowing the landing and letting the
// fingers open before withdrawing. The rest of the cycle is a quiet pause.
export function coffeeGrip(pose) {
  const t = coffeeBeat(pose);
  return Math.min(t, Math.max(0, ((8.5 - t) * 1.55) / 2.3));
}

// A schedule change finishes the current sip. Before the rim reaches the
// mouth, retrace the approach instead of starting a drink just to leave.
export function finishCoffee(pose) {
  const t = coffeeBeat(pose);
  // The brewed mug has no saucer to be laid on: once it stands, he lets go.
  const end = pose.fromBrew ? (t < 3.5 ? 0.6 : Math.max(t, 7.7)) : t < 2.9 ? 0 : Math.max(t, 8.5);
  if (pose.fromBrew && t < 0.6) return { remaining: 0, direction: 1, end: pose.t };
  // In his second cup too the clock runs on from where it is.
  return { remaining: Math.abs(end - t), direction: end < t ? -1 : 1, end: pose.t + end - t };
}

// How fast that is played. With the brewed mug he does not linger at the lips, and the
// fingers open briskly: a new request waits about three seconds, not nine.
export function exitPace(pose) {
  if (!pose?.fromBrew) return 1;
  const t = coffeeBeat(pose);
  return t > 2.95 && t < 4.1 ? 5 : t > 1.5 && t < 5.6 ? 0.9 : 1.6;
}
export function exitSeconds(pose) {
  let { remaining, direction, end } = pose.coffeeExit,
    s = 0;
  while (remaining > 0) {
    const pace = exitPace({ ...pose, t: end - direction * remaining });
    s += Math.min(0.02, remaining / pace);
    remaining -= 0.02 * pace;
  }
  return s + 0.05;
}

export function makeSaucer(T, base, mesh) {
  const profile = [
    [0, 0],
    [5.2, 0],
    [8.5, 1.1],
    [8.8, 1.5],
    [8.7, 1.9],
    [8.4, 2],
    [5.4, 1],
    [0, 1],
  ];
  const plate = mesh(
    base,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      40,
    ),
    0xffefd2,
    5,
    0,
    -CUP_DEPTH,
  );
  plate.name = 'life-saucer';
  const rim = mesh(plate, new T.TorusGeometry(8.52, 0.14, 6, 40), 0x177b80, 0, 1.98, 0);
  rim.rotation.x = Math.PI / 2;
  return plate;
}
