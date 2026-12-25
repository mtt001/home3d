import { shaftGrip } from './life_tool_grip.js';
import { pulse, smooth } from './life_story.js';

export const pullEnabled = new URLSearchParams(globalThis.location?.search).get('lifePull') !== 'off';

export function fridgePull(T, door, root, cup, box) {
  const bar = cup(door, 0x22647a, -26, 106, 7, 1.25, 23);
  bar.name = 'life-fridge-pull';
  for (const y of [94, 114]) {
    box(door, 0xd1dbe1, -26, y, 4, 3, 2.5, 6);
    cup(door, 0xf2ac45, -26, y, 7, 1.43, 2.6);
  }
  const { frame, hand } = shaftGrip(T, true);
  const axis = new T.Vector3(0, 1, 0),
    turn = new T.Quaternion(),
    swivel = new T.Quaternion(),
    p = new T.Vector3();
  const angle = 1.62;
  const open = (time) => pulse(time % 14, 0.77, 11.81, 1.0);
  function aim(t, point) {
    const k = open(t);
    turn.setFromAxisAngle(axis, angle * k);
    // A handshake grip on the upright bar: fingers point away from him and
    // follow the forearm, so the wrist stays straight as the door swings.
    swivel.setFromAxisAngle(axis, -(angle + 0.55) * k + 0.05);
    p.set(2.93, 0, 6.53).applyQuaternion(swivel).add(bar.position).applyQuaternion(turn).add(door.position).add(door.parent.position);
    const reach = pulse(t, 0, 12.58, 0.63);
    point[0] = 24 + (p.x - 24) * reach;
    point[1] = 14 + (-p.z - 14) * reach;
    point[2] = 87 + (p.y - 87) * reach;
  }
  function pose(t, milk, pick, point) {
    // Cancel the support-palm height correction from reachTo so the shaft stays
    // between the pads.
    milk.elbow = 0.7 * (1 - pick);
    point[2] += 0.74 * milk.elbow;
    milk.curl = 0.38 + 0.212 * smooth((pick - 0.18) / 0.65);
    frame.hands[1].copy(root.quaternion).multiply(turn).multiply(swivel).multiply(hand);
    milk.hands[1].slerp(frame.hands[1], 1 - pick);
    milk.wrist = pulse(t, 0, 12.65, 0.45);
    // Begin wrapping before the wrist arrives at the shaft.
    frame.close = smooth(t / .75) * smooth((2.60 - t) / .78)
      + smooth((t - 9.85) / .90) * smooth((12.60 - t) / .78);
    // Uncurl first, clear the shaft sideways and pass around the free
    // edge of the open door. Reverse this path after replacing the milk.
    const free = 1 - frame.close;
    const spread = Math.sin(Math.PI * free);
    const k = open(t);
    frame.curl = milk.curl + (0.94 - milk.curl) * frame.close - (0.1 + 0.24 * k) * spread;
    point[0] -= ((-2.4 + 4 * k * (1 - free) ** 6) * free + k * free ** 1.65 * spread) * (1 - pick);
    point[1] -= ((2.2 + 1.8 * k * free) * free + 0.65 * spread) * (1 - pick);
    milk.handle = t < 2.60 || t > 10.00 ? frame : null;
  }
  return { open, aim, pose, angle };
}
