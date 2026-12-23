// The dog grid stops at different distances on either side of the chair.
// Follow each animated head in world space instead of reaching into empty air.
import { extendedLife, smooth } from './life_story.js';
export const morningPets =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeMorning') !== 'off';

export function morningGreeting(T, root, model, arms) {
  if (!morningPets || !model) return;
  const spine = model.getObjectByName('Abdomen'),
    neck = model.getObjectByName('Neck');
  if (!spine || !neck || !arms.sides.L.palm || !arms.sides.R.palm) return;
  const q = new T.Quaternion(),
    axis = new T.Vector3(),
    local = new T.Vector3(),
    goal = new T.Vector3();
  const contact = new T.Vector3(0, 0.2, -0.075);
  const flat = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
  const slots = ['R', 'L'].map((side, i) => ({
    side,
    sign: i ? -1 : 1,
    id: 'dog-rig-狗-' + (i + 1),
    start: 8.85 + i * 2.1,
    point: new T.Vector3(),
    amount: 0,
  }));
  return (pose) => {
    if (pose.alone) return; // up before the dogs: nobody to greet yet
    let bend = 0,
      look = 0;
    for (const s of slots) {
      const t = pose.t - s.start;
      s.amount = 0;
      if (t < 0 || t > 4.1) {
        s.checked = false;
        s.dog = s.head = null;
        continue;
      }
      if (!s.checked) {
        s.checked = true;
        s.release = null;
        s.seen = false;
        s.dog = root.parent?.getObjectByName(s.id);
        s.head = s.dog?.getObjectByName('head');
      }
      if (!s.head) continue;
      s.head.getWorldPosition(goal);
      root.worldToLocal(local.copy(goal));
      if (
        !s.dog.parent ||
        !s.dog.visible ||
        local.x * s.sign < 3 ||
        local.x * s.sign > 48 ||
        local.z > -22 ||
        local.z < -79 ||
        local.y < 20 ||
        local.y > 60
      ) {
        s.release ??= t;
      }
      if (s.release === null) {
        s.point.copy(goal);
        s.seen = true;
      } else if (!s.seen || t - s.release >= 0.65) continue;
      const fade = s.release === null ? 1 : 1 - smooth((t - s.release) / 0.65);
      s.amount = smooth(t / 1.2) * smooth((4.1 - t) / 1.15) * pose.weight * fade;
      s.stroke = Math.sin((t - 1.2) * 5.1);
      bend = 1 - (1 - bend) * (1 - s.amount);
      look += s.sign * s.amount;
    }
    if (!bend) return;
    axis.set(1, 0, 0).applyQuaternion(root.quaternion);
    arms.turn(spine, q.setFromAxisAngle(axis, -(0.91 + 0.11 * Math.max(0, look)) * bend));
    arms.turn(neck, q.setFromAxisAngle(axis, -0.04 * bend));
    axis.set(0, 1, 0).applyQuaternion(root.quaternion);
    arms.turn(neck, q.setFromAxisAngle(axis, -0.38 * look));
    q.copy(root.quaternion).multiply(flat);
    for (const s of slots) {
      // Rest the free palm above the knee. Lift over the muzzle on both
      // the incoming and outgoing arc, then stroke along the crown.
      local.set(s.sign * 15, 62 - root.position.y, -19);
      root.localToWorld(local);
      const a = s.amount;
      if (a) {
        goal
          .set(0, 11, 2.8 * s.stroke)
          .applyQuaternion(root.quaternion)
          .add(s.point);
        local.lerp(goal, a);
        local.y += 35 * a * (1 - a);
      }
      arms.reachTo(local, s.side, { hand: q, contact, weight: smooth(bend * 2) });
    }
  };
}
