// The same blade stays in the crock while the drawer is open. Lift it
// vertically past the rim before rotating into the original pan sweep.
import { smooth, pulse } from './life_story.js';
export const crockEnabled = new URLSearchParams(globalThis.location?.search).get('lifeCrock') !== 'off';

export function utensilCrock(T, root, base, spatula, mesh) {
  const profile = [
    [0, 0],
    [6.5, 0],
    [7.1, 0.65],
    [7.3, 11.5],
    [7.5, 12],
    [7.2, 12.5],
    [6.6, 12.5],
    [6.45, 1],
    [0, 1],
  ];
  const pot = mesh(
    base,
    new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      32,
    ),
    0x147b81,
    36,
    82,
    -34,
  );
  pot.name = 'life-crock';
  for (const [y, r] of [
    [2, 7.13],
    [11.6, 7.35],
  ]) {
    const band = mesh(pot, new T.TorusGeometry(r, 0.23, 6, 32), 0xffcc76, 0, y, 0);
    band.rotation.x = Math.PI / 2;
  }
  const rest = new T.Quaternion().setFromEuler(new T.Euler(0.21, 0.42, 0, 'YXZ'));
  const seat = new T.Vector3(0, 24, 0).applyQuaternion(rest).add(pot.position);
  seat.y += 1.15;
  const dock = new T.Vector3();
  let moving = 0,
    reach = 0,
    close = 0,
    drawer = 0;
  function plan(time, points, grip) {
    const t = time % 14;
    const returning = time >= 14 && t < 2.5;
    // Start parked on entry. Later cycles play the pickup backwards first.
    const phase = returning ? 1.4 - t : t - 4.65;
    const swing = smooth((phase - 0.55) / 0.84);
    const up = smooth(phase / 0.55);
    const swingArc = Math.sin(Math.PI * swing);
    reach = smooth((phase + 1.03) / 0.79);
    close = smooth((phase + 0.43) / 0.31);
    moving = smooth((phase + 0.12) / 0.12);
    drawer = pulse(t, 2.45, 3.59, 0.56);
    const target = points[1];
    const hand = smooth((phase + 1.06) / 0.73);

    const arc = Math.sin(Math.PI * hand);
    target[0] = 10 + (seat.x - 10) * hand + 5 * arc;
    target[1] = 22 - 9 * drawer + (-seat.z - 22) * hand - 9 * arc;
    target[2] = 76 + (seat.y - 76) * hand + 8 * arc + 20 * up;
    target[0] += (grip.x - target[0]) * swing;
    target[1] += (-grip.z - target[1]) * swing;
    target[2] += (grip.y + root.position.y - target[2]) * swing + 10 * swingArc;
    spatula.quaternion.slerp(rest, 1 - swing);
    return swing;
  }
  function settle(right, box) {
    box.position.z = 9 * drawer;
    // During the station fade the parent groups scale about different origins.
    dock.copy(seat).multiply(base.scale).add(base.position);
    // Keep the palm socket on the wrist even when the tool is parked.
    const scale = right.scale.x;
    spatula.position.copy(dock).sub(right.position).multiplyScalar(scale > 0 ? (1 - moving) / scale : 0);
  }
  function hold(frame) {
    frame.weight = reach;
    frame.close = close;
    return frame;
  }
  return { plan, settle, hold };
}
