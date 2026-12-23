// Home3D · What he holds during a house job (life_house.js). Built the first time it is needed.
// Frame of the avatar: s to his right, f forward, h over the floor (cm).
import { stopAt, vacuumBeat, mealBeat, thingBeat, BITES } from './life_house.js';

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

  // ---- meals: a tray over his knees, the dishes of the day and what he eats with ----
  const ball = (parent, color, x, y, z, r, sx = 1, sy = 1, sz = 1) => {
    const m = part(parent, new T.SphereGeometry(r, 12, 8), color, x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const disc = (parent, color, x, y, z, r, h, r1 = r) => part(parent, new T.CylinderGeometry(r, r1, h, 24), color, x, y, z);
  const around = (n, r, fn) => { for (let i = 0; i < n; i++) fn(r * Math.cos(i * 2.4) * Math.sqrt((i + 0.5) / n), r * Math.sin(i * 2.4) * Math.sqrt((i + 0.5) / n), i); };
  const BOWL = new Set(['congee', 'noodles', 'beef']);
  // Food local to the middle of the dish; returns what goes down as he eats.
  function serve(dish, food) {
    const left = new T.Group();
    left.name = 'meal-food';
    if (BOWL.has(food)) {
      part(dish, new T.CylinderGeometry(9, 5.5, 6.5, 28, 1, true), 0xf6f1e4, 0, 3.4, 0, { side: T.DoubleSide });
      disc(dish, 0xf6f1e4, 0, 0.4, 0, 5.5, 0.8);
      part(dish, new T.TorusGeometry(9, 0.35, 8, 32), 0x2f6f95, 0, 6.6, 0).rotation.x = Math.PI / 2;
    } else {
      disc(dish, 0xf6f1e4, 0, 0.6, 0, 11.5, 1.2, 9);
    }
    if (food === 'toast') {
      for (const x of [-5.5, -1.5]) {
        part(left, new T.BoxGeometry(7.5, 1.4, 7.5), 0xa8661f, x, 2 + (x + 5.5) * 0.3, -1);
        part(left, new T.BoxGeometry(6.3, 1.6, 6.3), 0xf0c773, x, 2 + (x + 5.5) * 0.3, -1);
      }
      disc(left, 0xfffdf4, 5, 1.6, 1.5, 4.6, 0.7);
      ball(left, 0xf7a81b, 5, 2.2, 1.5, 1.8, 1, 0.6, 1);
    } else if (food === 'fruit') {
      around(16, 8, (x, z, i) => ball(left, [0xd8362f, 0xf59a23, 0x86b33c, 0xf4df6a][i % 4], x, 2.8, z, 1.8));
    } else if (food === 'dumplings') {
      around(8, 8, (x, z, i) => ball(left, 0xf3e4bd, x, 2.4, z, 2.6, 1.1, 0.55, 0.65).rotation.set(0, i, 0));
    } else if (food === 'fried' || food === 'curry') {
      ball(left, food === 'fried' ? 0xf1ca55 : 0xfbf8ee, food === 'fried' ? 0 : -3.5, 1.2, 0, 7, 1, 0.55, 1);
      if (food === 'curry') {
        ball(left, 0x9a5b12, 4, 1.2, 0, 6.5, 1, 0.3, 1.2);
        around(5, 4, (x, z, i) => part(left, new T.BoxGeometry(1.8, 1.8, 1.8), i % 2 ? 0xe0781f : 0xd9b46a, x + 4, 3, z));
      } else around(18, 5.5, (x, z, i) => ball(left, [0x4f8f3a, 0xe0661f, 0xfff0a6][i % 3], x, 1.2 + 3.9 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 49)), z, 0.7));
    } else {
      disc(left, food === 'congee' ? 0xf7f4ea : food === 'beef' ? 0x8a3b12 : 0xd9a441, 0, 4.8, 0, 8.2, 0.5);
      if (food !== 'congee') around(7, 4.5, (x, z, i) => {
        const strand = part(left, new T.TorusGeometry(2.6 + (i % 3) * 0.5, 0.28, 5, 18, 4.6), 0xf2dc9a, x, 5.3, z);
        strand.rotation.set(Math.PI / 2, 0, i * 1.7);
      });
      if (food === 'beef') around(5, 5, (x, z) => part(left, new T.BoxGeometry(2.6, 1.8, 2.2), 0x5a2a14, x, 5.9, z));
      around(8, 6, (x, z) => ball(left, 0x4f8f3a, x, 5.6, z, 0.65, 1.4, 0.6, 1));
      if (food === 'congee') {
        disc(dish, 0xf6f1e4, 13, 0.6, 1, 4.6, 1.2, 3.6);
        around(9, 3, (x, z, i) => ball(dish, i % 3 ? 0x5e7a2c : 0xb8442c, 13 + x, 1.8, z + 1, 0.9));
      }
    }
    dish.add(left);
    return left;
  }
  const BITE_COLOUR = { toast: 0xf0c773, fruit: 0xd8362f, dumplings: 0xf3e4bd, fried: 0xf1ca55, curry: 0xb9782a, noodles: 0xf2dc9a, beef: 0xf2dc9a, congee: 0xf7f4ea };
  function buildMeal(group, pose) {
    const { food, tool } = pose.menu ?? { food: 'fried', tool: 'spoon' };
    const tray = new T.Group();
    tray.name = 'meal-tray';
    part(tray, new T.BoxGeometry(58, 3, 30), 0xb57842, 0, 76, -20);
    for (const x of [-28, 28]) {
      part(tray, new T.BoxGeometry(2.5, 75, 3), 0xb57842, x, 37.5, -30);
      part(tray, new T.BoxGeometry(2.5, 2, 26), 0xb57842, x, 1, -20);
    }
    disc(tray, 0xcfe8f2, -19, 82.5, -24, 3.4, 10, 3);
    const dish = new T.Group();
    dish.name = 'meal-dish';
    const left = serve(dish, food);
    const stick = new T.Group();
    stick.name = 'meal-' + tool;
    if (tool === 'spoon') {
      part(stick, new T.CylinderGeometry(0.55, 0.4, 13, 8), 0xc9ced3, 0, 2.5, 0, { metalness: 0.7 });
      ball(stick, 0xc9ced3, 0, 9.6, 0, 2, 1, 1.5, 0.45);
    } else if (tool === 'chopsticks') {
      for (const x of [-0.7, 0.7]) part(stick, new T.CylinderGeometry(0.22, 0.42, 22, 8), 0x8a5a2b, x, 4, 0).rotation.z = x * 0.04;
    }
    const morsel = ball(stick, BITE_COLOUR[food], 0, tool === 'chopsticks' ? 15 : tool === 'spoon' ? 10 : 0, tool === 'spoon' ? 0.8 : 0, food === 'toast' ? 2 : 1.6, 1, 0.8, 1);
    morsel.name = 'meal-bite';
    group.add(tray, dish, stick);
    return { group, tray, dish, left, stick, morsel, tool, food };
  }
  const place = v(), lip = v(), at = v(), rest = v(), tip = v(), aimed = Q();
  function meal(prop, pose, weight) {
    const beat = mealBeat(pose.t), { end, yaw, origin } = pose;
    // Tray and dish stand in the frame of the place he sits, whatever his body does.
    const station = (out, s, f, h) => planned(pose,
      { x: end.x + s * Math.cos(yaw) + f * Math.sin(yaw), y: end.y + s * Math.sin(yaw) - f * Math.cos(yaw) }, h, out);
    station(prop.tray.position, 0, 0, 0);
    prop.tray.rotation.y = -yaw - root.rotation.y;
    station(prop.dish.position, 0, 21, 77.5);
    prop.dish.rotation.y = prop.tray.rotation.y;
    const gone = beat.eaten;
    prop.left.visible = gone < 0.99;
    const shrink = 1 - 0.45 * gone;
    prop.left.scale.set(shrink, 1 - 0.65 * gone, shrink);
    if (BOWL.has(prop.food)) prop.left.position.y = 4.8 * (0.65 * gone);
    if (prop.food === 'fruit' || prop.food === 'dumplings') {
      prop.left.scale.setScalar(1);
      const n = prop.left.children.length, each = prop.food === 'fruit' ? 2 : 1;
      prop.left.children.forEach((m, i) => { m.visible = i >= Math.round(gone * BITES) * each && i < n; });
    }
    const on = weight * beat.hands;
    const hand = prop.tool === 'hand';
    // Where the tip of what he holds goes: into the dish, then to his lips.
    station(rest, 2, 21, BOWL.has(prop.food) ? 84 : 81);
    if (k.head) k.inHead(lip, 0, 0.0103, 0.256);
    else station(lip, 0, 6, 120);
    tip.copy(rest).lerp(lip, beat.lift);
    tip.y += 2 * Math.sin(Math.PI * beat.lift);
    const reach = prop.tool === 'chopsticks' ? 14 : prop.tool === 'spoon' ? 10.5 : 4;
    // The palm sits behind the tip: to his right and, over the dish, above it.
    at.set(0.75, 0.55 - 0.95 * beat.lift, 0.15 + 0.1 * beat.lift).normalize();
    place.copy(tip).addScaledVector(at, reach);
    k.turnBody(k.spine, v(1, 0, 0), -0.1 * on * (1 - beat.lift));
    k.turnBody(k.head, v(1, 0, 0), -0.12 * on * (1 - beat.lift));
    k.reach('R', place, k.wrapR, on, { relax: 0.35, tuck: 0.5 * on });
    arms.grip('R', (hand ? 0.55 : 0.72) * on);
    const held = palm('R', low);
    if (held) {
      at.subVectors(tip, held).normalize();
      prop.stick.position.copy(held).addScaledVector(at, hand ? 4.5 : 0.5).y -= hand ? 0.5 : 0;
      prop.stick.quaternion.setFromUnitVectors(UP, at);
    }
    prop.stick.visible = on > 0.5 && (!hand || beat.carrying);
    prop.morsel.visible = beat.carrying;
    // The other hand steadies the dish.
    station(a, -20, 13, 78.5);
    k.reach('L', a, k.wrapL, on, { relax: 0.4, tuck: 0.4 * on });
    arms.grip('L', 0.3 * on);
    prop.group.userData.off = [on > 0.99 && held ? held.distanceTo(place) : null, beat.eaten];
  }

  // The dishes, both hands, from the chair to the sink.
  function buildClear(group, pose) {
    const dish = new T.Group();
    dish.name = 'meal-dish';
    const food = pose.menu?.food ?? 'fried';
    serve(dish, food).visible = false;
    group.add(dish);
    return { group, dish };
  }
  function clearing(prop, pose, weight) {
    const { stop, t, i } = stopAt(pose);
    const put = stop.kind === 'put' ? smooth((t - 0.6) / 1.4) : 0;
    const up = weight * (i ? 1 : smooth(t / 0.8));
    local(place, 0, 27, 101);
    if (put > 0) place.lerp(planned(pose, stop.wall, 80, b), put);
    prop.dish.position.copy(place);
    const hands = up * (1 - smooth((t - 2.2) / 0.8) * (stop.kind === 'put' ? 1 : 0));
    for (const [side, s] of [['L', -1], ['R', 1]]) {
      at.set(s * 11.5, 1.5, 3).add(place);
      k.reach(side, at, side === 'R' ? k.wrapR : k.wrapL, hands, { relax: 0.35, tuck: 0.4 * hands });
      arms.grip(side, 0.35 * hands);
    }
    k.turnBody(k.spine, v(1, 0, 0), -0.25 * put * hands);
    prop.dish.visible = up > 0.3 || put > 0;
  }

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
      k.turnBody(k.spine, v(1, 0, 0), -0.6 * low2);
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

  const jobs = { tidy: [buildTidy, tidy], vacuum: [buildVacuum, vacuum], meal: [buildMeal, meal], clear: [buildClear, clearing] };
  const props = new Map();
  return (pose, weight) => {
    const job = jobs[pose.id], key = pose.id + (pose.menu?.food ?? '');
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
}
