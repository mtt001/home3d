// Home3D · What he holds during a house job (life_house.js). Built the first time it is needed.
// Frame of the avatar: s to his right, f forward, h over the floor (cm).
import { shaftGrip } from './life_tool_grip.js';
import { stopAt, vacuumBeat, thingBeat } from './life_house.js';
import { vacuumStep } from './standing_work.js';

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
    // `ahead` puts the bar that far along the palm from the wrist, under the fingers.
    out.set(s * (r + (options?.off ?? 2.6)), 0, options?.ahead ?? 0).applyQuaternion(tilt).add(centre);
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
    const grip = part(group, new T.CylinderGeometry(1.1, 1.1, 12, 14), 0x2b2f36);
    grip.name = 'vacuum-grip';
    const body = new T.Group();
    body.name = 'vacuum-body';
    part(body, new T.CylinderGeometry(4.6, 4.6, 13, 20), 0x7d4f9e, 0, 0, 0, { metalness: 0.35 });
    part(body, new T.CylinderGeometry(3.8, 3.8, 11, 20), 0xbfd8e6, 0, -11, 0, { transparent: true, opacity: 0.6 });
    part(body, new T.BoxGeometry(2.6, 9, 2.2), 0x2b2f36, 0, 5.5, 4.6);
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
  const IN_PALM = { ahead: 4.87, off: 3.24, elbowOut: -.25 }, wrap = shaftGrip(T).frame;
  const GRIP_R = 2, CLEAR = 2.8;   // the motor hangs this much lower, clear of the hand on the handle
  const handle = v(), foot = v(), mine = v(), mineFoot = v(), tilt = Q(), low = v(), neck = v();
  const stride = [[0,0],[0,0]];
  const freeSwing = v(), freeOptions = { relax: .55, tuck: .25, bend: v(0, -1, 0), bendWeight: 1 };
  function vacuum(prop, pose, weight) {
    const beat = vacuumBeat(pose), { stop, t } = stopAt(pose);
    const floor = -root.position.y, sweep = beat.sweep, turn = beat.turn * sweep;
    const taking = stop.kind === 'take', putting = stop.kind === 'put';
    const hands = weight * (taking ? smooth(t / 1) : putting ? 1 - smooth((t - 2.6) / 0.8) : 1);
    const go = sweep * weight;
    if (go) {
      const shift = vacuumStep(stride, (t-1.2)*2.6, go);
      // Keep the hips over the supporting shoe as the other foot steps.
      arms.stoop?.(-6 * go, stride, shift * .45, true);
    }
    k.turnBody(k.spine, v(1, 0, 0), -(.27 + .075 * beat.push) * sweep * weight);
    k.turnBody(k.spine, UP, -0.5 * turn * weight);
    k.turnBody(k.head, v(1, 0, 0), -.18 * sweep * weight);
    turnY.setFromAxisAngle(UP, -turn);
    // In use: the handle pushes out and pulls back, the head stays flat on the floor ahead.
    const f = 44 + 17 * beat.push * sweep + 6 * (1 + beat.push) / 2 * sweep, h = 95.4 - 2.7 * beat.push * sweep;
    const use = local(mine, 8, f, h).applyQuaternion(turnY);
    const far = local(mineFoot, 1, f + Math.sqrt(130 * 130 - (h - 5) ** 2), 0).applyQuaternion(turnY);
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
    tilt.setFromUnitVectors(UP, up.subVectors(handle, foot).normalize());
    hold('R', handle, tilt, hands, GRIP_R, 0.94, IN_PALM);
    wrap.hands[1].copy(k.frame.hands[1]);
    wrap.grasp(arms, hands);
    const right = palm('R', low);
    if (right && hands > 0.6) handle.lerp(a.set(-(GRIP_R + IN_PALM.off), 0, -IN_PALM.ahead).applyQuaternion(tilt).add(right), clamp((hands - 0.6) / 0.35));
    axis.subVectors(foot, handle).normalize();
    neck.copy(foot).y += 6;
    // The other hand swings loosely beside him for balance.
    arms.grip('L', 0.34 * hands);
    // The free arm follows the push softly, leaving the handle hand fixed.
    if (go) {
      local(freeSwing, -17, 21 - 2 * beat.push * go, 81);
      k.reach('L', freeSwing, k.wrapL, go, freeOptions);
    }
    prop.grip.position.copy(handle);
    prop.grip.quaternion.copy(tilt);
    prop.body.position.copy(handle).addScaledVector(axis, 9 + CLEAR).z -= 3;
    prop.body.quaternion.setFromUnitVectors(UP, up.copy(axis).negate());
    lay(prop.wand, a.copy(handle).addScaledVector(axis, 12 + CLEAR), neck);
    prop.head.position.copy(foot);
    prop.head.position.y = Math.max(floor, foot.y - (beat.held < 1 ? 4 : 0));
    prop.head.rotation.set(0, Math.atan2(-(foot.x - handle.x), -(foot.z - handle.z)), 0);
    prop.group.userData.off = [null,
      right && hands > 0.99 ? right.distanceTo(a.set(GRIP_R + IN_PALM.off, 0, IN_PALM.ahead).applyQuaternion(tilt).add(handle)) : null];
  }

  const ball = (parent, color, x, y, z, r, sx = 1, sy = 1, sz = 1) => {
    const m = part(parent, new T.SphereGeometry(r, 12, 8), color, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const disc = (parent, color, x, y, z, r, h, r1 = r) => part(parent, new T.CylinderGeometry(r, r1, h, 24), color, x, y, z);
  const at = v();

  // ---- tidying: three loose things, each carried home ----
  const THINGS = ['cushion', 'magazine', 'cup'];
  function buildTidy(group) {
    const things = THINGS.map((name) => {
      const g = new T.Group();
      g.name = 'tidy-' + name;
      group.add(g);
      return g;
    });
    const [cushion, magazine, cup] = things;
    ball(cushion, 0x2f7d8c, 0, 0, 0, 10, 1.7, 0.6, 1.5);
    ball(cushion, 0xf0d9a8, 0, 5.6, 0, 1.4, 1, 0.5, 1);
    part(magazine, new T.BoxGeometry(20, 1.2, 27), 0xf4f1ea);
    part(magazine, new T.BoxGeometry(18, 0.2, 12), 0xc4503a, 0, 0.7, -5);
    disc(cup, 0x2f6f95, 0, 0, 0, 3.6, 9, 3.2);
    part(cup, new T.TorusGeometry(2.6, 0.6, 8, 16), 0x2f6f95, 4.2, 0, 0);
    return { group, things };
  }
  // Each hand: offset from the middle of the thing (s right, f forward, h up).
  const GRIPS = { cushion: [['L', -19, 0, 0], ['R', 19, 0, 0]], magazine: [['R', 12, -6, 0]], cup: [['R', 6, -1, 0]] };
  const HOLD = { cushion: [0, 30, 100], magazine: [2, 24, 98], cup: [8, 25, 100] };
  function tidy(prop, pose, weight) {
    let off = null;
    THINGS.forEach((name, k2) => {
      const beat = thingBeat(pose, k2), stop = pose.stops[2 * k2 + (beat.home ? 1 : 0)];
      const spot = beat.home ? stop.lives : stop.lies, thing = prop.things[k2];
      planned(pose, spot, spot.h, thing.position);
      const hands = weight * beat.hands;
      if (beat.held > 0) thing.position.lerp(local(a, ...HOLD[name]), beat.held);
      thing.position.y += 8 * Math.sin(Math.PI * beat.held);
      thing.rotation.y = beat.held > 0.5 ? 0 : -root.rotation.y + (beat.home ? 0 : 0.7);
      if (hands <= 0) return;
      // Bend to what is low; straighten as it comes up.
      const low2 = clamp((95 - spot.h) / 50) * (1 - beat.held) * hands;
      // Knees first, the back less: not a straight-legged fold.
      arms.stoop?.(16 * low2);
      k.turnBody(k.spine, v(1, 0, 0), -0.48 * low2);
      for (const [side, s, f, h] of GRIPS[name]) {
        at.copy(thing.position).add(b.set(s, h, -f));
        k.reach(side, at, side === 'R' ? k.wrapR : k.wrapL, hands, { relax: 0.35, tuck: 0.3 * hands });
        arms.grip(side, (name === 'cup' ? 0.66 : 0.3) * hands);
        const p = palm(side, low);
        if (p && beat.held > 0.99 && hands > 0.99) off = p.distanceTo(at);
      }
    });
    prop.group.userData.off = [off];
  }

  const jobs = { tidy: [buildTidy, tidy], vacuum: [buildVacuum, vacuum] };
  // The wash and the bedding are fetched the first time he sets out on one of them.
  const CHORES = ['laundry', 'takein', 'bed'], idle = new T.Group();
  let fetching = null, chores = null;
  const fetchChores = () => fetching ??= import('./life_chores_rig.js').then((m) => {
    const c = chores = m.houseChores(T, { ...k, planned });
    jobs.laundry = jobs.takein = [c.buildWash, c.wash];
    jobs.bed = [c.buildBed, c.bed];
  }).catch((e) => { fetching = null; console.warn('chores', e); });
  const props = new Map();
  const draw = (pose, weight) => {
    const job = jobs[pose.id], key = pose.id;
    if (!job && CHORES.includes(key)) {
      fetchChores();
      for (const other of props.values()) other.group.visible = false;
      return idle;
    }
    if (!props.has(key)) {
      const group = new T.Group();
      group.name = 'house-' + pose.id;
      root.add(group);
      props.set(key, job[0](group, pose));
    }
    for (const other of props.values()) other.group.visible = false;
    const prop = props.get(key);
    prop.group.visible = true;
    job[1](prop, pose, weight);
    return prop.group;
  };
  draw.rest = () => { wrap.restore(); chores?.rest(); };
  return draw;
}
