// The coffee station is a standing counter. Other uses of the sip pose
// (portrait previews, free gestures) have no surface to put a cup on.
import { sipping } from './life_sip.js';
const enabled = sipping && new URLSearchParams(globalThis.location?.search).get('lifeSaucer') !== 'off';
export const atCounter = (pose) =>
  enabled &&
  pose?.id === 'coffee' &&
  pose.choreography &&
  pose.itemId === '廚房-7' &&
  Number.isFinite(pose.height);
export const coffeeBeat = (pose) => pose.t % 10;
const CUP_DEPTH = 40; // room for the forearm to reach down without folding the wrist
export const cupRest = (pose) => [12, CUP_DEPTH, pose.height + 6];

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
  const end = t < 2.9 ? 0 : Math.max(t, 8.5);
  return { remaining: Math.abs(end - t), direction: end < t ? -1 : 1, end };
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
