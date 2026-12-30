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
  const wrap = frame.grasp, padAxis = new T.Vector3(), padPalm = new T.Quaternion(), padTurn = new T.Quaternion();
  frame.grasp = (arms, k) => {
    wrap(arms, k);
    const { palm, fingers } = arms.sides.R;
    if (k && palm && fingers[3]?.[2]) {
      padAxis.set(1, 0, 0).applyQuaternion(palm.getWorldQuaternion(padPalm));
      arms.turn(fingers[3][2], padTurn.setFromAxisAngle(padAxis, .10 * k));
    }
  };
  const angle = 1.62;
  const open = (time) => pulse(time % 14, 0.77, 11.81, 1.0);
  function handClock(t) {
    if (t < .77) return t < .285 ? .47 * t / .285 : .47 + .24 * (t - .285) / .485;
    if (t >= 1.77 && t < 2.55) return 1.80 + .24 * (t - 1.77) / .78;
    if (t >= 10 && t < 10.81) return 10.54 + .24 * (t - 10) / .81;
    if (t >= 11.81 && t < 12.55) return 11.81 + .24 * (t - 11.81) / .74;
    if (t >= 12.55 && t < 13.20) return 12.05 + .93 * (t - 12.55);
    return t;
  }
  const closeAt = t => {
    const u = handClock(t);
    return pulse(u, .47, 2.04, .24) + pulse(u, 10.54, 12.05, .24);
  };
  const handPickAt = (t, pick) => {
    const direct = pick * (1 - closeAt(t));
    if (t <= 9.78 || t >= 10.81) return direct;
    const u = (t - 9.78) / 1.03, a = smooth((10.72 - 9.78) / 1.07);
    const slope = -6 * ((10.72 - 9.78) / 1.07) * (1 - (10.72 - 9.78) / 1.07) / 1.07;
    const eased = (2*u*u*u - 3*u*u + 1)*a + (u*u*u - 2*u*u + u)*slope*1.03;
    const blend = .1 * (1 - smooth((t - 10.02) / .2));
    return blend * eased + (1 - blend) * direct;
  };
  function aim(t, point) {
    const k = open(t);
    turn.setFromAxisAngle(axis, angle * k);
    // A handshake grip on the upright bar: fingers point away from him and
    // follow the forearm, so the wrist stays straight as the door swings.
    swivel.setFromAxisAngle(axis, -(angle + 0.55) * k + 0.05);
    p.set(2.93, 0, 6.53).applyQuaternion(swivel).add(bar.position).applyQuaternion(turn).add(door.position).add(door.parent.position);
    // Ease into and out of the initial pull with a flatter peak speed.
    const clock = handClock(t);
    const u = Math.max(0, Math.min(1, clock / .63));
    const approach = (u < .2 ? u * u / .4 : u > .8 ? .8 - (1-u)*(1-u)/.4 : u-.1) / .8;
    const reach = t < .77 ? approach : pulse(clock, 0, 12.58, 0.63);
    // Pass just in front of the door as the fingers approach the bar.
    if (t < .77) p.z -= .3 * Math.sin(Math.PI * t / .77);
    point[0] = 24 + (p.x - 24) * reach;
    point[1] = 14 + (-p.z - 14) * reach;
    point[2] = 87 + (p.y - 87) * reach;
  }
  function pose(t, milk, pick, point) {
    // Cancel the support-palm height correction from reachTo so the shaft stays
    // between the pads.
    const handPick = handPickAt(t, pick);
    milk.elbow = 0.7 * (1 - handPick);
    point[2] += 0.74 * milk.elbow;
    milk.curl = 0.38 + 0.212 * smooth((pick - 0.18) / 0.65);
    frame.hands[1].copy(root.quaternion).multiply(turn).multiply(swivel).multiply(hand);
    milk.hands[1].slerp(frame.hands[1], 1 - handPick);
    milk.wrist = pulse(handClock(t), 0, 12.65, 0.45);
    frame.close = closeAt(t);
    // Uncurl first, clear the shaft sideways and pass around the free
    // edge of the open door. Reverse this path after replacing the milk.
    const free = 1 - frame.close;
    const spread = Math.sin(Math.PI * free);
    const k = open(t);
    frame.curl = 0.38 + 0.56 * frame.close - (0.1 + 0.24 * k) * spread
      + (milk.curl - 0.38) * (1 - frame.close);
    point[0] -= ((-2.4 + 4 * k * (1 - free) ** 6) * free + k * free ** 1.65 * spread) * (1 - handPick);
    point[1] -= ((2.2 + 1.8 * k * free) * free + 0.65 * spread) * (1 - handPick);
    point[0] += .2 * pulse(t, 10.15, 10.81, .2);
    point[0] -= .03 * pulse(t, 9.7, 10.5, .2);
    milk.handle = t < 2.55 || t > 10 ? frame : null;
  }
  return { open, aim, pose, angle, closeAt, handPickAt };
}
