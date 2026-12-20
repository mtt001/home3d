import { chopstickGeometry } from './life_chopsticks.js';
import { supper } from './life_supper.js';
import { smooth } from './life_story.js';
import { setDownTime } from './life_transition.js';

export const bites = new URLSearchParams(globalThis.location?.search).get('lifeBite') !== 'off';

// Solve the grip before arm IK, then aim the two rigid sticks from the
// resulting palm. All distances below are centimetres in the avatar frame.
export function dinnerBite(T, { root, head, right, left, mesh }) {
  const nod = new URLSearchParams(globalThis.location?.search).get('lifeNod') !== 'off';
  const neck = nod && head.parent?.name === 'Neck' && head.parent;
  const torso = neck && neck.parent?.name === 'Torso' && neck.parent;
  const sticks = right.children.slice();
  const shaft = chopstickGeometry(T);
  if (shaft) for (const stick of sticks) {
    stick.geometry = shaft;
    stick.material.color.setHex(0xffffff);
    stick.material.vertexColors = true;
  }
  const plate = supper(T, left.getObjectByName('life-dinner-bowl')?.children[0], right, mesh);
  const food = plate?.food ?? mesh(right, new T.SphereGeometry(1.65, 12, 8), 0xffad40, 0, 0, 0);
  food.name = 'life-bite';
  food.material.transparent = true;
  let leaf;
  if (!plate) {
    leaf = mesh(food, new T.SphereGeometry(1, 10, 6), 0x478429, 0, 0.92, 0);
    leaf.scale.set(1.25, 0.74, 1.4);
    leaf.material.transparent = true;
  }
  const lip = new T.Vector3(),
    aim = new T.Vector3(),
    axis = new T.Vector3(),
    gap = new T.Vector3(),
    rest = new T.Vector3();
  const forward = new T.Vector3(0, 0, -1),
    flat = new T.Quaternion();
  const hands = [new T.Quaternion(), new T.Quaternion()];
  const support = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(forward, new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0)),
  );
  const grip = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), forward, new T.Vector3(1, 0, 0)),
  );
  const offset = new T.Vector3(-3, 2, -3),
    turn = new T.Quaternion();
  const vertical = new T.Vector3(0, 1, 0);
  let cycle, time, up, arc, pinch, size;
  function plan({ t, weight, setDown = 0 }, points, arms) {
    const elapsed = Math.max(0, t - 2.3);
    // Use the same quotient for the wrist and the plate at exact cycle boundaries.
    cycle = Math.floor(elapsed / 4.6);
    time = elapsed - cycle * 4.6;
    up = smooth((time - 0.68) / 1.32) - smooth((time - 2.55) / 1.45);
    arc = 4 * up * (1 - up);
    pinch = smooth((time - 0.23) / 0.4) - smooth((time - 2.29) / 0.35);
    size = smooth((time - 0.32) / 0.27) - smooth((time - 2.11) / 0.25);
    // Lead with the chest, then dip the chin as the chopsticks arrive.
    // Dinner freezes its clock on interruption, so unwind on the release clock.
    axis.set(1, 0, 0).applyQuaternion(root.quaternion);
    const settle = weight * (1 - smooth(setDown / setDownTime));
    const lean = (smooth((time - 1.16) / 0.86) - smooth((time - 2.42) / 0.93)) * settle;
    const dip = (smooth((time - 1.44) / 0.65) - smooth((time - 2.32) / 0.72)) * settle;
    if (torso && lean) arms.turn(torso, turn.setFromAxisAngle(axis, -0.14 * lean));
    if (neck && dip) arms.turn(neck, turn.setFromAxisAngle(axis, -0.085 * dip));
    const gaze = (-0.3 + 0.17 * up) * weight + (torso ? 0.055 * lean : 0);
    arms.turn(head, turn.setFromAxisAngle(axis, gaze));
    root.worldToLocal(head.localToWorld(lip.set(0, 0.0103, 0.254)));
    hands[0].copy(root.quaternion).multiply(support);
    hands[1]
      .copy(root.quaternion)
      .multiply(turn.setFromAxisAngle(vertical, 0.62 + 0.45 * up))
      .multiply(grip);
    points[0] = [-11, 23, 84 + 6 * up];
    points[1] = [
      11 + 4 * up + 3 * arc,
      20 + (-lip.z - 11) * up + 5 * arc,
      102 + (lip.y + root.position.y - 104) * up + 4 * arc,
    ];
    plate?.reach(cycle, time, points[1], settle);
  }
  function place(lift, weight, bowl) {
    bowl.position.y = 7 * lift;
    aim.copy(left.position).add(bowl.position);
    aim.y += 5.6;
    if (plate) aim.add(plate.shift);
    aim.lerp(lip, up);
    aim.z -= 1.5 * up + 5 * arc;
    aim.y += 3 * arc;
    axis.subVectors(aim, right.position).sub(offset).normalize();
    gap.set(-axis.z, 0, axis.x).normalize();
    // At table height interpolate back to the existing plate supports.
    // Advance rotation near the lip and slow it during peak wrist travel.
    const flatten = (1 - lift) * (1 + 1.8 * lift * (lift - 0.5));
    // Turn a broad slice edge-on without leaving the tips at their initial span.
    const squeeze = shaft && plate ? plate.squeeze(cycle, up) : 0;
    for (const [i, s] of sticks.entries()) {
      const sign = i ? 1 : -1;
      s.position
        .copy(axis)
        .multiplyScalar(5)
        .add(offset)
        .addScaledVector(gap, sign * 1.45);
      s.position.lerp(rest.set(sign, -3.175, 6.25), 1 - lift);
      rest
        .copy(axis)
        .addScaledVector(gap, (sign * (1.25 - (1.48 + squeeze) * pinch)) / 12)
        .normalize();
      s.quaternion.setFromUnitVectors(forward, rest).slerp(flat, flatten);
    }
    food.position.copy(axis).multiplyScalar(16.8).add(offset);
    food.visible = size > 0 && lift > 0.8;
    if (plate) return plate.place(cycle, time, up, lift, size, weight);
    food.scale.setScalar(size * smooth((lift - 0.8) / 0.2));
    food.material.opacity = leaf.material.opacity = weight;
  }
  return { plan, place, hands };
}
