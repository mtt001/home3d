// Home3D · What he holds during a house job (life_house.js). Built the first time it is needed.
// Frame of the avatar: s to his right, f forward, h over the floor (cm).
import { stopAt, vacuumBeat } from './life_house.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };

export function houseRig(T, k) {
  const { root, arms, v, part, local } = k;
  const Q = () => new T.Quaternion();
  const UP = v(0, 1, 0), turnY = Q(), a = v(), b = v(), axis = v(), up = v();
  const palm = (side, out) => {
    const p = arms.sides[side].palm;
    return p ? root.worldToLocal(p.getWorldPosition(out)) : null;
  };
  // A plan point of the flat, at height h, in the avatar's root.
  const planned = (pose, p, h, out = v()) =>
    root.worldToLocal(out.set(p.x - (pose.origin?.x ?? 0), h, p.y - (pose.origin?.y ?? 0)));
  // Wrap one hand round an upright (or tilted by `tilt`) bar of radius r whose middle is `centre`.
  const hand = Q(), out = v();
  function hold(side, centre, tilt, weight, r = 2, curl = 0.72, options) {
    const s = side === 'R' ? 1 : -1;
    out.set(s * (r + 2.6), 0, 0).applyQuaternion(tilt).add(centre);
    hand.copy(side === 'R' ? k.wrapR : k.wrapL).premultiply(tilt);
    k.reach(side, out, hand.clone(), weight, { relax: 0.3, tuck: 0.3 * weight, ...options });
    arms.grip(side, curl * weight);
  }
  const bar = (parent, r0, r1, color, more) => part(parent, new T.CylinderGeometry(r0, r1, 1, 14), color, 0, 0, 0, more);
  // Lay a unit cylinder from p to q.
  const lay = (mesh, p, q) => {
    axis.subVectors(q, p);
    const length = axis.length();
    mesh.position.copy(p).addScaledVector(axis, 0.5);
    if (length > 0.01) mesh.quaternion.setFromUnitVectors(UP, axis.divideScalar(length));
    mesh.scale.set(1, Math.max(0.01, length), 1);
  };

  function buildVacuum(group) {
    const grip = part(group, new T.CylinderGeometry(1.9, 1.9, 12, 14), 0x2b2f36);
    grip.name = 'vacuum-grip';
    const body = new T.Group();
    body.name = 'vacuum-body';
    part(body, new T.CylinderGeometry(4.6, 4.6, 13, 20), 0x7d4f9e, 0, 0, 0, { metalness: 0.35 });
    part(body, new T.CylinderGeometry(3.8, 3.8, 11, 20), 0xbfd8e6, 0, -11, 0, { transparent: true, opacity: 0.6 });
    part(body, new T.BoxGeometry(2.6, 10, 2.2), 0x2b2f36, 0, 6, 4.6);
    group.add(body);
    const wand = bar(group, 1.5, 1.5, 0x9aa3ad, { metalness: 0.6 });
    wand.name = 'vacuum-wand';
    const head = new T.Group();
    head.name = 'vacuum-head';
    part(head, new T.BoxGeometry(26, 4.4, 9), 0x2b2f36, 0, 2.3, 0);
    part(head, new T.BoxGeometry(22, 1.6, 5), 0x7d4f9e, 0, 5.2, 0.5);
    part(head, new T.CylinderGeometry(1.9, 1.9, 6, 12), 0x55606b, 0, 6, 3);
    group.add(head);
    return { group, grip, body, wand, head };
  }
  const GRIP_R = 2;
  const handle = v(), foot = v(), mine = v(), mineFoot = v(), tilt = Q(), wandTilt = Q(), low = v(), neck = v();
  function vacuum(prop, pose, weight) {
    const beat = vacuumBeat(pose), { stop, t } = stopAt(pose);
    const floor = -root.position.y, sweep = beat.sweep, turn = beat.turn * sweep;
    const taking = stop.kind === 'take', putting = stop.kind === 'put';
    const hands = weight * (taking ? smooth(t / 1) : putting ? 1 - smooth((t - 2.6) / 0.8) : 1);
    k.turnBody(k.spine, v(1, 0, 0), -0.14 * sweep * weight);
    k.turnBody(k.spine, UP, -0.5 * turn * weight);
    turnY.setFromAxisAngle(UP, -turn);
    // In use: the handle pushes out and pulls back, the head stays flat on the floor ahead.
    const f = 20 + 9 * beat.push * sweep, h = 90 - 3 * beat.push * sweep;
    const use = local(mine, 8, f, h).applyQuaternion(turnY);
    const far = local(mineFoot, 1, f + Math.sqrt(100 * 100 - (h - 5) ** 2), 0).applyQuaternion(turnY);
    // Carried between places: upright and close, the head just off the floor.
    use.lerp(local(a, 17, 14, 98), 1 - sweep);
    far.lerp(local(b, 14, 27, 7), 1 - sweep);
    handle.copy(use);
    foot.copy(far);
    if (beat.held < 1) {
      // On its wall mount, then lifted off it (or hung back).
      const mount = taking ? pose.stops[0] : pose.stops.at(-1);
      const to = { x: Math.sin(mount.yaw), y: -Math.cos(mount.yaw) };
      const reach = Math.hypot(mount.wall.x - mount.end.x, mount.wall.y - mount.end.y);
      const at = (d) => ({ x: mount.end.x + to.x * d, y: mount.end.y + to.y * d });
      planned(pose, at(reach - 5), 98, a);
      planned(pose, at(reach - 4), 16, b);
      handle.lerpVectors(a, use, beat.held);
      foot.lerpVectors(b, far, beat.held);
    }
    // The right hand holds the handle; what is drawn follows the palm that is really there.
    tilt.setFromUnitVectors(UP, up.subVectors(handle, foot).normalize()).slerp(Q(), 0.45);
    hold('R', handle, tilt, hands, GRIP_R);
    k.frame.grasp(arms, hands, hands);
    const right = palm('R', low);
    if (right && hands > 0.6) handle.lerp(a.set(-(GRIP_R + 2.6), 0, 0).applyQuaternion(tilt).add(right), clamp((hands - 0.6) / 0.35));
    axis.subVectors(foot, handle).normalize();
    neck.copy(foot).y += 6;
    // The left hand cups the motor from the other side.
    const left = hands * smooth(sweep * 1.5);
    const second = v().copy(handle).addScaledVector(axis, 11);
    if (left > 0) {
      wandTilt.setFromUnitVectors(UP, up.copy(axis).negate());
      k.turnBody(k.spine, v(1, 0, 0), -0.08 * left);
      hold('L', second, wandTilt, left, 4.6, 0.6, { elbowOut: 0.16, tuck: 0 });
      k.other.grasp(arms, left, left);
    }
    prop.grip.position.copy(handle);
    prop.grip.quaternion.copy(tilt);
    prop.body.position.copy(handle).addScaledVector(axis, 9).z -= 3;
    prop.body.quaternion.setFromUnitVectors(UP, up.copy(axis).negate());
    lay(prop.wand, a.copy(handle).addScaledVector(axis, 12), neck);
    prop.head.position.copy(foot);
    prop.head.position.y = Math.max(floor, foot.y - (beat.held < 1 ? 4 : 0));
    prop.head.rotation.set(0, Math.atan2(-(foot.x - handle.x), -(foot.z - handle.z)), 0);
    const l = palm('L', b);
    prop.group.userData.off = [left > 0.99 && l ? l.distanceTo(a.set(-7.2, 0, 0).applyQuaternion(wandTilt).add(second)) : null,
      right && hands > 0.99 ? right.distanceTo(a.set(GRIP_R + 2.6, 0, 0).applyQuaternion(tilt).add(handle)) : null];
  }

  const jobs = { vacuum: [buildVacuum, vacuum] };
  const props = new Map();
  return (pose, weight) => {
    const job = jobs[pose.id];
    if (!props.has(pose.id)) {
      const group = new T.Group();
      group.name = 'house-' + pose.id;
      root.add(group);
      props.set(pose.id, job[0](group));
    }
    const prop = props.get(pose.id);
    prop.group.visible = true;
    job[1](prop, pose, weight);
    return prop.group;
  };
}
