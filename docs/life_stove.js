import { toolGrip, spatulaGrip } from './life_tool_grip.js';
// The existing handle and blade form one rigid tool. Solve the right palm
// from the cutting edge, after the left-hand IK has placed the pan.
import { pulse, stir, smooth } from './life_story.js';
import { downwardGaze, stoveSide } from './life_feed_gaze.js';

export function stoveMotion(T, root, head, left, spatula, crock) {
  const gaze = head && downwardGaze(T, root, head);
  const grip = new T.Vector3(),
    offset = new T.Vector3(),
    tilt = new T.Quaternion(),
    blade = new T.Quaternion();
  const euler = new T.Euler(0, 0, 0, 'YXZ');
  function watch(time, arms, weight) {
    const t = time % 14;
    const { lift } = stir(time);
    const pan = 1 - pulse(t, 0, 5.9, 1.35);
    const focus = crock ? pulse(t, 3.12, 5.88, 0.85) + (time >= 14 ? pulse(t, 0, 2.32, 0.8) : 0) : 0;
    if (gaze)
      gaze(
        arms,
        weight,
        stoveSide(t) * (1 - focus) + focus,
        0.08 + 0.03 * pan,
        (10 - 11 * pan) * (1 - focus) + 38 * focus,
        (76 + 24 * pan + 19 * lift) * (1 - focus) + 106 * focus,
        (-21 - 20 * pan) * (1 - focus) - 30 * focus,
      );
  }
  const edge = new T.Vector3();
  let strength = 0;
  function guide(time, points) {
    const t = time % 14;
    const { tip } = stir(time);
    const blend = 1 - pulse(t, 0, 6.04, 0.99);
    const u = (t + 0.45) % 2.5;
    // Move aside before launch. Keep the blade away until the food lands.
    const clear = pulse(u, 0, 1.43, 0.48) * pulse(t, 6, 13.95, 0.65);
    const sweep = time * 3.1;
    tilt.setFromEuler(euler.set(tip, 0, 0.035 * Math.sin(time * 2), 'XYZ'));
    blade.setFromEuler(
      euler.set(0.78 + 0.25 * clear, 0.81 + 0.23 * Math.sin(sweep) + 0.31 * clear, 0, 'YXZ'),
    );
    spatula.quaternion.copy(tilt).multiply(blade);
    grip.set(
      18 + 6 * Math.cos(sweep) * (1 - clear) + 18 * clear,
      -1.58 + 5 * clear,
      -18 + 5 * Math.sin(sweep) + 4 * clear,
    );
    edge.copy(grip);
    strength = blend * (1 - clear);
    grip
      .add(offset.set(0, 24, 0).applyQuaternion(blade))
      .applyQuaternion(tilt)
      .add(left.position);
    if (crock) {
      strength = crock.plan(time, points, grip) * (1 - clear);
      return;
    }
    const target = points[1];
    const arc = Math.sin(Math.PI * blend);
    target[0] += (grip.x - target[0]) * blend + 14 * arc;
    target[1] += (-grip.z - target[1]) * blend;
    target[2] += (grip.y + root.position.y - target[2]) * blend + 16 * arc;
  }
  // The blade carries nearby pieces partway up its slope. Sample each
  // piece from its unmodified pan position so replay never integrates drift.
  function scoop(veg) {
    const p = veg.position;
    const amount = strength * smooth(1 - Math.hypot(p.x - edge.x, p.z - edge.z) / 7);
    p.y += 3.2 * amount;
    p.x -= 2.5 * amount;
    p.z -= 1.6 * amount;
    veg.rotation.z += 0.55 * amount;
  }
  const hold = toolGrip && spatulaGrip(T, root, spatula);
  return { watch, guide, scoop, spatulaGrip: crock ? (time) => crock.hold(hold(time)) : hold || null };
}
