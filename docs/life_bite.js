import { chopstickGeometry } from './life_chopsticks.js';
import { supper } from './life_supper.js';
import { smooth } from './life_story.js';
import { setDownTime } from './life_transition.js';
import { GRIP, dressBowl, utensil } from './life_meal.js';

export const bites = new URLSearchParams(globalThis.location?.search).get('lifeBite') !== 'off';

// Solve the grip before arm IK, then aim the two rigid sticks from the
// resulting palm. All distances below are centimetres in the avatar frame.
export function dinnerBite(T, { root, head, right, left, mesh }, menu) {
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
  // The classic supper is rice with the wok's vegetables; the other meals dress the same bowl.
  const own = menu && menu.tool !== 'classic' ? menu : null;
  const tool = own?.tool === 'spoon' || own?.tool === 'hand' ? own.tool : 'chopsticks';
  const bowlMesh = left.getObjectByName('life-dinner-bowl');
  const eaten = own && bowlMesh && dressBowl(T, bowlMesh, bowlMesh.children[0], own.food, mesh);
  const held = tool !== 'chopsticks' && utensil(T, right, tool, own.food, mesh);
  if (held) for (const stick of sticks) stick.visible = false;
  const plate = own ? null : supper(T, bowlMesh?.children[0], right, mesh);
  const food = plate?.food ?? mesh(right, new T.SphereGeometry(own ? 0.9 : 1.65, 12, 8), 0xffad40, 0, 0, 0);
  food.name = 'life-bite';
  food.material.transparent = true;
  let leaf;
  if (!plate) {
    leaf = mesh(food, new T.SphereGeometry(1, 10, 6), 0x478429, 0, 0.92, 0);
    leaf.scale.set(1.25, 0.74, 1.4);
    leaf.material.transparent = true;
    if (own) {
      food.material.color.setHex(0xf2dc9a);
      leaf.visible = false;
    }
    // Noodles hang from the tips on the way up.
    if (own?.food === 'noodles' || own?.food === 'beef') for (const [x, z, len] of [[-0.5, 0.2, 6], [0.3, -0.4, 4.5], [0.6, 0.5, 5.3]]) {
      const strand = mesh(food, new T.CylinderGeometry(0.22, 0.22, len, 6), 0xf2dc9a, x, -len / 2, z);
      strand.name = 'life-noodle';
      strand.material.transparent = true;
    }
  }
  const lip = new T.Vector3(),
    aim = new T.Vector3(),
    axis = new T.Vector3(),
    gap = new T.Vector3(),
    rest = new T.Vector3();
  const forward = new T.Vector3(0, 0, -1),
    along = new T.Vector3(0, 1, 0),
    flat = new T.Quaternion();
  const hands = [new T.Quaternion(), new T.Quaternion()];
  const support = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(forward, new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0)),
  );
  const grip = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), forward, new T.Vector3(1, 0, 0)),
  );
  const turn = new T.Quaternion(), back = new T.Quaternion();
  const vertical = new T.Vector3(0, 1, 0);
  // Grip and tip in the palm's axes; the wrist is placed so that the tip arrives.
  const line = GRIP[tool];
  const starts = (tool === 'chopsticks' ? line.at : [line.at]).map((p) => new T.Vector3(...p));
  // The classic supper turns the first shaft across the index pad. Keep its
  // grip just outside the pad while preserving the eating tip.
  if (menu?.tool === 'classic') starts[0].add(new T.Vector3(-.04, .15, -.03));
  const way = tool === 'chopsticks' ? null : new T.Vector3(...line.dir).normalize();
  const point = way ? starts[0].clone().addScaledVector(way, line.length) : new T.Vector3(...line.tip);
  const across = new T.Vector3(...(line.across ?? [0, 0, 1])).normalize();
  const reachTip = new T.Vector3(), tipAt = new T.Vector3();
  let cycle, time, up, arc, pinch, size;
  const spot = [0, 0, 0], side = new T.Vector3();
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
    // Hold the bite at the lips, then make a small chewing motion as the hand returns.
    const chew = smooth((time - 2.38) / .22) * (1 - smooth((time - 3.35) / .4));
    const gaze = (-0.3 + 0.17 * up + .018 * chew * Math.sin(time * 18)) * weight + (torso ? 0.055 * lean : 0);
    arms.turn(head, turn.setFromAxisAngle(axis, gaze - .22 * up * weight));
    root.worldToLocal(head.localToWorld(lip.set(0, -0.0257, 0.254)));
    hands[0].copy(root.quaternion).multiply(support);
    hands[1]
      .copy(root.quaternion)
      .multiply(turn.setFromAxisAngle(vertical, 0.62 + 0.45 * up))
      .multiply(grip);
    // Cradle the bowl close to the belly, with the supporting elbow low.
    points[0] = [-10, 12 + 3 * up, 84 + 9 * up];
    points[1] = [
      11 + 4 * up + 3 * arc,
      20 + (-lip.z - 11) * up + 5 * arc,
      102 + (lip.y + root.position.y - 104) * up + 4 * arc,
    ];
    // Sets supper's `shift` to the piece he takes next; aimAt() adds it.
    spot[0] = spot[1] = spot[2] = 0;
    plate?.reach(cycle, time, spot, settle);
  }
  // Where the food end has to be now, in the avatar frame.
  function aimAt(lift, settle, bowl) {
    bowl.position.y = 7 * lift;
    aim.copy(left.position).add(bowl.position);
    aim.y += 5.6;
    // supper.shift is measured from the middle of the rice, not from the air above it.
    if (plate) aim.add(plate.shift).add(side.set(-0.88, -0.8, 0));
    aim.lerp(lip, up);
    aim.z -= 1.5 * up + 5 * arc;
    aim.y += 3 * arc;
    return aim;
  }
  /** The world position of the right palm that puts the tip on the food or at his lips. */
  function wrist(lift, settle, bowl, out) {
    reachTip.copy(point).applyQuaternion(turn.copy(root.quaternion).invert().multiply(hands[1]));
    return root.localToWorld(out.copy(aimAt(lift, settle, bowl)).sub(reachTip));
  }
  function place(lift, weight, bowl, palm) {
    aimAt(lift, weight, bowl);
    // The palm's turn in the avatar frame: what is held is rigid in it.
    if (palm) palm.getWorldQuaternion(turn).premultiply(back.copy(root.quaternion).invert());
    else turn.copy(back.copy(root.quaternion).invert()).multiply(hands[1]);
    const squeeze = shaft && plate ? plate.squeeze(cycle, up) : 0.14;
    const half = Math.max(0.42, Math.min(1.4, 2.7 - (1.48 + squeeze) * pinch)) - (plate ? 0.07 : 0);
    tipAt.copy(point).applyQuaternion(turn).add(right.position);
    // The tips close level, from the sides, as they did over the plate.
    gap.copy(across).applyQuaternion(turn);
    side.copy(point).applyQuaternion(turn);
    side.set(-side.z, 0, side.x).normalize();
    gap.copy(side.dot(gap) < 0 ? side.negate() : side);
    // Supper's pieces lie with their solid part along his left to right: close across that.
    if (plate) gap.set(0, 0, -1);
    // The arm stops a little short of where it was sent: the tips still close on what was aimed at.
    if (!held && aim.distanceTo(tipAt) < 3) tipAt.copy(aim);
    const flatten = (1 - lift) * (1 + 1.8 * lift * (lift - 0.5));
    axis.set(0, 0, 0);
    if (held) {
      rest.copy(way).applyQuaternion(turn);
      axis.copy(rest);
      held.group.quaternion.setFromUnitVectors(along, rest);
      held.group.position.copy(starts[0]).applyQuaternion(turn);
      held.group.visible = lift > 0.8;
      held.morsel.visible = size > 0 && lift > 0.8;
    } else for (const [i, s] of sticks.entries()) {
      const sign = i ? 1 : -1;
      aim.copy(starts[i]).applyQuaternion(turn).add(right.position);
      rest.copy(tipAt).addScaledVector(gap, sign * half).sub(aim);
      const front = rest.length();
      rest.divideScalar(front);
      axis.addScaledVector(rest, 0.5);
      s.position.copy(starts[i]).applyQuaternion(turn).addScaledVector(rest, front - 12);
      s.position.lerp(aim.set(sign, -3.175, 6.25), 1 - lift);
      s.quaternion.setFromUnitVectors(forward, rest).slerp(flat, flatten);
    }
    axis.normalize();
    if (held) food.position.copy(point).applyQuaternion(turn);
    else food.position.copy(tipAt).sub(right.position).addScaledVector(axis, -0.05);
    food.visible = !held && size > 0 && lift > 0.8;
    eaten?.(Math.min(1, (cycle + smooth((time - 0.32) / 0.27)) / 8), cycle * 4.6 + time);
    if (plate) return plate.place(cycle, time, up, lift, size, weight);
    food.scale.setScalar(size * smooth((lift - 0.8) / 0.2));
    food.material.opacity = leaf.material.opacity = weight;
  }
  return { plan, place, wrist, hands };
}
