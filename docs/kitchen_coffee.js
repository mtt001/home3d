// Coffee corner on the east counter (廚房-9), from the owner's kitchen photo (2026-12-21):
// electric grinder at the fridge end, bean jars, a pour-over dripper on a glass carafe on a blue mat,
// a scale, and the two oval dog bowls in front. Owner: 「手沖咖啡，左邊的電動磨豆機，2個小狗碗，都是日常在做的」.
// Daily Life scenes here: 'brew' (grind, then pour over) and 'bowls' (mix the dogs' fresh food).
//
// Cabinet-local coordinates in cm: x along the cabinet front (+ = east, the owner's left when facing it),
// z into the counter (+ = toward the back wall), y above the worktop.
import { shaftGrip } from './life_tool_grip.js';
export const CORNER_ID = '廚房-9';
export const STAND = 15;                 // the owner stands this far in front of the worktop edge
export const SPOT = {
  grinder: [13, 0, -4], spout: [13, 14, -11],
  dripper: [-15, 0, -4], dripperTop: [-15, 19.5, -4],
  bowlA: [9, 0, -23], bowlB: [-12, 0, -23],
  scale: [-1, 0, -2], jars: [4, 0, 19],
};
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const pulse = (t, a, b, r = 0.8) => smooth((t - a) / r) * smooth((b - t) / r);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

// ---------- static dressing (part of the cabinet group, front = -z) ----------
export function coffeeCorner(T, d = 60) {
  const g = new T.Group();
  g.name = 'coffee-corner';
  const lam = (color, extra = {}) => new T.MeshLambertMaterial({ color, ...extra });
  const add = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent; m.receiveShadow = true; g.add(m); return m; };
  const box = (w, h, dd, mat, x, y, z) => add(new T.BoxGeometry(w, h, dd), mat, x, y, z);
  const cyl = (r0, r1, h, mat, x, y, z, seg = 20, open = false) => add(new T.CylinderGeometry(r0, r1, h, seg, 1, open), mat, x, y, z);
  const black = lam('#1c1d1f'), steel = lam('#b8bec2'), dark = lam('#3c4044');
  // Electric burr grinder: black stand, column, outlet, grind dial, motor, steel hopper, single-dose tray.
  const [gx, , gz] = SPOT.grinder;
  box(10, 3, 13, black, gx, 1.5, gz);
  box(7, 26, 7, black, gx, 16, gz + 3);
  box(3.2, 3, 5, steel, gx, SPOT.spout[1] + 1.5, gz - 5.5);
  cyl(4.6, 4.6, 10, dark, gx, 34, gz + 2, 24);
  cyl(4.2, 4.2, 12, black, gx, 45, gz + 2, 24);
  cyl(4, 4, 8, steel, gx, 55, gz + 2, 24);
  cyl(6.2, 4.4, 2, lam('#ece6dc'), gx, 60, gz + 2, 24);
  // Bean jars with red lids, one stacked like the photo.
  const glass = lam('#5b3b25', { transparent: true, opacity: 0.86 }), lid = lam('#c9241f');
  for (const [x, z, y0] of [[-1, 17, 0], [6, 16, 0], [12, 21, 0], [2, 24, 0], [2, 24, 11.5]]) {
    cyl(3.3, 3.3, 10, glass, SPOT.jars[0] + x - 4, y0 + 5, z, 16);
    cyl(3.5, 3.5, 1.6, lid, SPOT.jars[0] + x - 4, y0 + 10.8, z, 16);
  }
  // Pour-over: blue mat, glass carafe, cream dripper with a paper filter.
  const [dx, , dz] = SPOT.dripper;
  box(15, 0.4, 14, lam('#2d5fb0'), dx, 0.2, dz);
  cyl(4.6, 4.9, 12, lam('#dfeef2', { transparent: true, opacity: 0.38, depthWrite: false }), dx, 6.4, dz, 24, true);
  const handle = add(new T.TorusGeometry(3, 0.6, 6, 14, Math.PI), lam('#20262a'), dx - 5.4, 7, dz);
  handle.rotation.z = Math.PI / 2;
  cyl(6.4, 3, 7, lam('#efe4cf'), dx, 15.9, dz, 24, true);
  cyl(5.9, 2.6, 6.4, lam('#fbf6ec', { side: T.DoubleSide }), dx, 16.2, dz, 24, true);
  cyl(5, 5, 0.6, lam('#efe4cf'), dx, 12.7, dz, 24);
  // Scale with a teal weighing plate and a kitchen timer.
  const [sx, , sz] = SPOT.scale;
  box(12, 2, 14, lam('#f3f4f2'), sx, 1, sz);
  box(11, 1, 10, lam('#62c4c0'), sx, 2.5, sz + 1.5);
  box(6, 2.6, 5, lam('#fafafa'), sx + 1, 1.3, sz - 11);
  // Two cream oval baking-dish bowls with loop handles, long side along the counter front.
  for (const key of ['bowlA', 'bowlB']) {
    const [bx, , bz] = SPOT[key];
    const outer = add(new T.CylinderGeometry(1, 0.86, 1, 28, 1, true), lam('#f5ecd9', { side: T.DoubleSide }), bx, 2.6, bz);
    outer.scale.set(10, 5.2, 6.2);
    const floor = add(new T.CircleGeometry(1, 28), lam('#efe3cb'), bx, 0.5, bz);
    floor.rotation.x = -Math.PI / 2; floor.scale.set(8.6, 5.3, 1);
    const rim = add(new T.TorusGeometry(1, 0.06, 6, 28), lam('#f9f3e6'), bx, 5.2, bz);
    rim.rotation.x = Math.PI / 2; rim.scale.set(10, 6.2, 1);
    for (const s of [-1, 1]) {
      const loop = add(new T.TorusGeometry(1.7, 0.45, 6, 12, Math.PI), lam('#f5ecd9'), bx + s * 10.8, 4.6, bz);
      loop.rotation.set(Math.PI / 2, 0, s * Math.PI / 2);
    }
  }
  return g;
}

// ---------- coordinates ----------
// Plan point of a cabinet-local spot (front = (-sin a, -cos a), as the furniture builder draws it).
export function spotPlan(anchor, [lx, , lz]) {
  const a = anchor.angle || 0, c = Math.cos(a), s = Math.sin(a);
  return { x: anchor.x + lx * c + lz * s, y: anchor.y - lx * s + lz * c };
}
// Base-frame position (x right, y up, z = -forward) of a spot for the owner standing at pose.end, facing pose.yaw.
export function spotBase(pose, key, lift = 0) {
  const p = spotPlan(pose.anchor, SPOT[key]), e = pose.end;
  const dx = p.x - e.x, dy = p.y - e.y, yaw = pose.yaw;
  return [dx * Math.cos(yaw) + dy * Math.sin(yaw), pose.height + SPOT[key][1] + lift, -(dx * Math.sin(yaw) - dy * Math.cos(yaw))];
}
// Wrist targets assume the nominal stand (owner on the cabinet centre line, STAND cm out): [right, forward, up].
const at = (key, dy = 0, top = 85) => { const [x, y, z] = SPOT[key]; return [-x, z + 30 + STAND, top + y + dy]; };

// Gooseneck kettle in the right hand: a vertical D-handle that the fingers wrap, turned so the
// spout points across the body. Kettle-local cm from the right wrist.
// `grip` is the hand's turn around that handle and `yaw` the kettle's: with the spout further across
// than the hand, the wrist pours from further out and the elbow stays by his ribs, not behind his back.
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const GRIP = 0.3, YAW = 1.3;
const HANDLE = rotY([-2.93, 0, -6.53], GRIP - YAW);   // the bar stays where the hand already holds it
export const KETTLE = { grip: GRIP, yaw: YAW, handle: HANDLE, tip: [HANDLE[0], -6, HANDLE[2] - 16.47] };
const turned = (p) => rotY(p, KETTLE.yaw);

// Wooden mixing spoon: the right hand wraps its shaft here (cm from the wrist).
// Pitch the shaft with the hand. Keep the tip at bowl depth by raising the wrist.
const SPOON_TURN = .75, SPOON_PITCH = -.24;
export const SPOON = rotY([-2.93, 6.53*Math.sin(SPOON_PITCH), -6.53*Math.cos(SPOON_PITCH)], SPOON_TURN);

// The powder jar in the left hand (cm from the wrist), and how far it is tipped.
const JAR = [4.95, 0, -6.5];
const jarTilt = (b) => -1.9 * Math.max(b.dustA, b.dustB);
// The hand points along its forearm: [across, up] in radians while resting, over each bowl, and waiting beside each.
const JAR_AIM = { rest: [0.6, -0.3], dustA: [0.87, -0.39], dustB: [1.25, -0.23], stirA: [0.47, -0.3], stirB: [1.12, -0.3] };
const jarAim = (b) => ['dustA', 'dustB', 'stirA', 'stirB'].reduce((v, k) => mix(v, JAR_AIM[k], b[k] ?? 0), JAR_AIM.rest);
// A point of the jar hand (cm from the wrist) once it is turned and tipped: [right, up, back].
const inJarHand = ([x, y, z], b) => {
  const a = jarTilt(b), [yaw, up] = jarAim(b), u = x * Math.cos(a) - y * Math.sin(a), v = x * Math.sin(a) + y * Math.cos(a);
  const h = v * Math.cos(up) - z * Math.sin(up), d = v * Math.sin(up) + z * Math.cos(up);
  return [u * Math.cos(yaw) - d * Math.sin(yaw), h, d * Math.cos(yaw) + u * Math.sin(yaw)];
};

// ---------- timelines (14 s loops like the other kitchen scenes) ----------
export function brewBeat(time) {
  const t = time % 14;
  return { t, grind: pulse(t, 0.5, 5.1, 0.55), carry: pulse(t, 4.9, 6.7, 0.45), tip: pulse(t, 5.5, 6.4, 0.3), pour: pulse(t, 7, 13.3, 0.6) };
}
export function bowlBeat(time) {
  const t = time % 14;
  return { t, dustA: pulse(t, 0.6, 3, 0.45), dustB: pulse(t, 2.9, 5.2, 0.45), stirA: pulse(t, 5.5, 9.7, 0.5), stirB: pulse(t, 9.7, 13.7, 0.5) };
}
export function coffeeTargets(id, time) {
  if (id === 'brew') {
    const b = brewBeat(time), cup = 6;   // the dosing cup sits 6 cm to the left hand's right
    const under = at('spout', -2); under[0] -= cup;
    const over = at('dripperTop', 6.5); over[0] -= cup;
    const left = mix(mix([-17, 20, 93], under, b.grind), over, b.carry);
    const tip = at('dripperTop', 8), [kx, , kz] = turned(KETTLE.tip);     // the spout tip sits over the paper filter
    const pour = [tip[0] - kx + 2.2 * Math.cos(time * 3), tip[1] + kz + 2.2 * Math.sin(time * 3), tip[2]];
    return [left, mix([16, 21, 101], pour, b.pour)];
  }
  if (id === 'bowls') {
    const b = bowlBeat(time);
    // The wrist goes where the tipped jar's mouth comes over the middle of the bowl.
    const over = (key, side) => { const m = inJarHand([JAR[0], JAR[1] + 4.6, JAR[2]], { dustA: 0, dustB: 0, [side]: 1 }), p = at(key, 14); return [p[0] - m[0], p[1] + m[2], p[2] - m[1]]; };
    const left = mix(mix(mix(mix([-17, 18, 93], over('bowlA', 'dustA'), b.dustA), over('bowlB', 'dustB'), b.dustB),
      [-19, at('bowlA')[1] + 8, 103], b.stirA), [-6, at('bowlB')[1] - 2, 104], b.stirB);   // while he stirs, the jar waits above the rims
    const [sx, , sz] = SPOON;   // the wrist sits behind and beside the spoon it holds
    const swirl = (key) => { const p = at(key, 14 - SPOON[1]); return [p[0] - sx + 2.5 * Math.cos(time * 5), p[1] + sz + 2.5 * Math.sin(time * 5), p[2]]; };
    return [left, mix(mix([24, 15, 100 - SPOON[1]], swirl('bowlA'), b.stirA), swirl('bowlB'), b.stirB)];
  }
  return null;
}

// ---------- Life props (owner base frame; positions solved from pose each frame) ----------
export function coffeeProps(T, id, { base, left, right, box, cup, mesh, root }) {
  const v = new T.Vector3();
  const tube = (parent, color, r = 0.35) => { const m = cup(parent, color, 0, 0, 0, r, 1); m.visible = false; return m; };
  const span = (m, a, b) => {   // stretch a unit cylinder from a to b (base frame)
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    m.scale.set(1, Math.max(len, 0.01), 1);
    m.quaternion.setFromUnitVectors(v.set(0, 1, 0), v.clone().set(dx, dy, dz).normalize());
  };
  const local = (obj, p) => { obj.updateWorldMatrix(true, false); base.updateWorldMatrix(true, false); const w = obj.localToWorld(new T.Vector3(...p)); return base.worldToLocal(w).toArray(); };
  const crumbs = (color, n) => Array.from({ length: n }, () => { const m = cup(base, color, 0, 0, 0, 0.45, 0.9); m.visible = false; return m; });
  if (id === 'brew') {
    // Gooseneck kettle (handle in the right hand) and the grinder's dosing cup in the left.
    const kettle = new T.Group(); right.add(kettle); kettle.rotation.y = KETTLE.yaw;
    const [hx, , hz] = KETTLE.handle, bz = hz - 7.4;
    cup(kettle, 0x2a2b2d, hx, -2.5, bz, 4.6, 10, 5.4);
    cup(kettle, 0x2a2b2d, hx, 3, bz, 2.4, 1);
    const [tx, ty, tz] = KETTLE.tip;
    const neck = new T.CatmullRomCurve3([[hx, -6, bz - 4.8], [hx, -1, bz - 7], [tx, 0.6, tz + 3], [tx, -1.6, tz + 0.8], [tx, ty, tz]].map((p) => new T.Vector3(...p)));
    mesh(kettle, new T.TubeGeometry(neck, 18, 0.55, 6, false), 0x2a2b2d, 0, 0, 0);
    const bar = cup(kettle, 0x1a1a1a, hx, -0.8, hz, 1.25, 10.4); bar.name = 'life-kettle-handle';
    for (const y of [4, -5.6]) box(kettle, 0x1a1a1a, hx, y, hz - 1.6, 1.6, 1.2, 3.8);
    const grip = root && shaftGrip(T), wrapHand = grip && new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), KETTLE.grip).multiply(grip.hand);
    if (grip) { grip.frame.weight = 1; grip.frame.close = 1; }
    const dose = new T.Group(); left.add(dose); dose.position.set(6, 0, 0);
    const doseCup = cup(dose, 0x55595e, 0, 0, 0, 2.7, 5.5, 2.5);
    doseCup.name = 'life-dose-cup';
    const grounds = cup(dose, 0x4a2a17, 0, -2.6, 0, 2.4, 0.4);
    const fall = crumbs(0x5a3420, 8);
    const water = tube(base, 0xd9eef5, 0.32); water.material.transparent = true; water.material.opacity = 0.75;
    const brewed = cup(base, 0x3b1a0b, 0, 0, 0, 4.2, 1);
    const drips = crumbs(0x3b1a0b, 3);
    kettle.name = 'life-kettle';
    const update = (time, weight, _m, pose) => {
      if (!pose?.anchor) return;
      const b = brewBeat(time);
      const spout = spotBase(pose, 'spout'), top = spotBase(pose, 'dripperTop'), carafe = spotBase(pose, 'dripper', 0.6);
      dose.rotation.z = 2.1 * b.tip;
      const fill = clamp01((b.t - 0.9) / 3.5) * (1 - clamp01((b.t - 5.6) / 0.7));
      grounds.scale.set(1, 1 + 7 * fill, 1); grounds.position.y = -2.6 + 1.4 * fill; grounds.visible = fill > 0.02;
      const mouth = local(dose, [0, 2.8, 0]);
      fall.forEach((m, i) => {
        const k = (time * 2.2 + i / fall.length) % 1;
        const grinding = b.t > 0.9 && b.t < 4.6, pouring = b.tip > 0.5;
        m.visible = grinding || pouring;
        const from = grinding ? spout : mouth, to = grinding ? mouth : top;
        m.position.set(from[0] + (to[0] - from[0]) * k + 0.6 * Math.sin(i * 7), from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k);
      });
      const tip = local(kettle, KETTLE.tip);
      water.visible = b.pour > 0.55;
      if (water.visible) span(water, tip, [top[0], top[1] - 2, top[2]]);
      const level = 8.5 * clamp01((b.t - 7.6) / 6);
      brewed.visible = level > 0.05;
      brewed.scale.y = Math.max(level, 0.01);
      brewed.position.set(carafe[0], carafe[1] + level / 2, carafe[2]);
      drips.forEach((m, i) => {
        const k = (time * 1.7 + i / 3) % 1;
        m.visible = b.pour > 0.55;
        m.position.set(carafe[0], top[1] - 7.5 - (11 - level) * k, carafe[2]);
      });
    };
    if (grip) update.spatulaGrip = () => { grip.frame.hands[1].copy(root.quaternion).multiply(wrapHand); return grip.frame; };
    return update;
  }
  if (id === 'bowls') {
    const jar = new T.Group(); left.add(jar); jar.position.set(...JAR);
    cup(jar, 0xd8a35a, 0, 0, 0, 3, 7);
    cup(jar, 0xf4f0e6, 0, 4.1, 0, 3.1, 1.3);
    jar.name = 'life-powder-jar';
    const spoon = new T.Group(); right.add(spoon); spoon.position.set(...SPOON); spoon.rotation.set(SPOON_PITCH,SPOON_TURN,0,"YXZ");
    cup(spoon, 0xb47b48, 0, -3, 0, 1.2, 13).name = 'life-spoon-shaft';
    const bowlOfSpoon = mesh(spoon, new T.SphereGeometry(2, 10, 6), 0xb47b48, 0, -10.5, 0);
    bowlOfSpoon.scale.set(1, 1.1, 0.45);
    const grip = root && shaftGrip(T);
    if (grip) { grip.frame.weight = 1; grip.frame.close = 1; }
    spoon.name = 'life-spoon';
    const dust = crumbs(0xd9b98a, 10);
    // The left hand wraps the jar and turns with it, so the jar never spins inside the fingers.
    const holdJar = root && { hands: [new T.Quaternion()], weight: 1, close: 0.56, grasp() {}, restore() {} };
    const wrapJar = holdJar && shaftGrip(T, false, 0).hand, roll = new T.Quaternion(), turn = new T.Euler(0, 0, 0, 'YXZ');
    const meals = ['bowlA', 'bowlB'].map(() => {
      const g = new T.Group(); base.add(g);
      const tofu = mesh(g, new T.SphereGeometry(1, 12, 8), 0xf7f2e4, -3, 1.6, 0); tofu.scale.set(5, 2, 3.8);
      const beans = mesh(g, new T.SphereGeometry(1, 12, 8), 0x6e4a5c, 3.4, 1.5, 0.4); beans.scale.set(4.6, 1.8, 3.6);
      const topping = mesh(g, new T.CircleGeometry(1, 16), 0xd9b98a, -3, 3.7, 0); topping.rotation.x = -Math.PI / 2;
      return { g, tofu, beans, topping };
    });
    const plain = new T.Color(0x6e4a5c), mixed = new T.Color(0x9b7a5e);
    const update = (time, weight, _m, pose) => {
      if (!pose?.anchor) return;
      const b = bowlBeat(time), keys = ['bowlA', 'bowlB'];
      const [yaw, up] = jarAim(b);
      jar.rotation.set(up, -yaw, jarTilt(b), 'YXZ');
      jar.position.set(...inJarHand(JAR, b));
      const mouth = local(jar, [0, 4.6, 0]);
      dust.forEach((m, i) => {
        const k = (time * 1.9 + i / dust.length) % 1, on = Math.max(b.dustA, b.dustB) > 0.5;
        m.visible = on;
        m.position.set(mouth[0] + Math.sin(i * 5) * 1.2, mouth[1] - 12 * k, mouth[2] + Math.cos(i * 3) * 1.2);
      });
      meals.forEach((meal, i) => {
        const p = spotBase(pose, keys[i]);
        meal.g.position.set(p[0], p[1], p[2]);
        const dusted = clamp01((b.t - (i ? 3.1 : 0.8)) / 1.8);
        const stirred = clamp01((b.t - (i ? 9.9 : 5.7)) / 3.6);
        meal.topping.scale.setScalar(Math.max(0.01, 4.4 * dusted * (1 - stirred)));
        meal.topping.visible = dusted * (1 - stirred) > 0.02;
        meal.beans.material.color.copy(plain).lerp(mixed, stirred);
        meal.tofu.scale.set(5 - 1.5 * stirred, 2 - 0.6 * stirred, 3.8);
        meal.beans.scale.set(4.6 + 2.6 * stirred, 1.8, 3.6 + 0.8 * stirred);
      });
    };
    if (holdJar) update.panGrip = (time) => {
      const b = bowlBeat(time);
      const [yaw, up] = jarAim(b);
      roll.setFromEuler(turn.set(up, -yaw, jarTilt(b)));
      holdJar.hands[0].copy(root.quaternion).multiply(roll).multiply(wrapJar);
      return holdJar;
    };
    if (grip) update.spatulaGrip = () => {
      grip.frame.hands[1].copy(root.quaternion).multiply(spoon.quaternion).multiply(grip.hand);
      return grip.frame;
    };
    return update;
  }
  return null;
}
