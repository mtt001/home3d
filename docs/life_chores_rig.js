// Home3D · The wash and the bedding (life_house.js stations). What is in his hands hangs from
// the house prop group and goes when he stops; what he leaves behind (washing on the pole, the
// folded pile, the quilt) stays in the flat. Everything is made once, the first time.
import { stopAt } from './life_house.js';

const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const ramp = (t, a, b) => smooth((t - a) / (b - a));
// A towel, a shirt and a pair of trousers, hanging from their top edge (cm): [w, h, x, y, turn].
const CLOTHES = [
  { color: 0x6fa8b8, width: 26, length: 46, parts: [[26, 46, 0, -23, 0]] },
  { color: 0xd9745b, width: 28, length: 42, parts: [[26, 42, 0, -21, 0], [9, 19, -15, -10, -0.6], [9, 19, 15, -10, 0.6]] },
  { color: 0x4a5a78, width: 24, length: 52, parts: [[24, 10, 0, -5, 0], [10.5, 44, -6.5, -30, 0], [10.5, 44, 6.5, -30, 0]] },
];

export function houseChores(T, k) {
  const { root, arms, v, part, local, planned } = k;
  const UP = v(0, 1, 0), FORWARD = v(1, 0, 0);
  const carry = v(), at = v(), to = v(), hand = v(), edge = v();
  const SOFT = { relax: 0.35, tuck: 0.15 };
  const scene = () => { let top = root; while (top.parent) top = top.parent; return top; };
  // A point of the plan in the flat's own coordinates.
  const world = (pose, p, h, out) => out.set(p.x - (pose.origin?.x ?? 0), h, p.y - (pose.origin?.y ?? 0));
  function cloth(parent, n) {
    const g = new T.Group();
    g.name = 'wash-' + n;
    for (const [w, h, x, y, turn] of CLOTHES[n].parts)
      part(g, new T.BoxGeometry(w, h, 1.2), CLOTHES[n].color, x, y, 0).rotation.z = turn;
    parent.add(g);
    return g;
  }
  // Both hands on a thing: `point(side)` fills `hand` with where that hand goes.
  function both(point, weight, curl) {
    for (let i = 0; i < 2; i++) {
      const side = i ? 'L' : 'R';
      point(i ? -1 : 1);
      k.reach(side, hand, side === 'R' ? k.wrapR : k.wrapL, weight, SOFT);
      arms.grip(side, curl * weight);
    }
  }
  // Bend to what is low.
  function bend(height, weight) {
    const low = clamp((95 - height) / 60) * weight;
    if (low > 0) k.turnBody(k.spine, FORWARD, -0.85 * low);
  }

  // ---- the wash ----
  let line = null;   // left in the flat: three on the pole, three folded on the board
  function washLine() {
    if (line) return line;
    const group = new T.Group();
    group.name = 'house-wash';
    scene().add(group);
    const hung = [], folded = [];
    for (let n = 0; n < 3; n++) {
      hung.push(cloth(group, n));
      folded.push(part(group, new T.BoxGeometry(CLOTHES[n].width * 0.7, 2.4, CLOTHES[n].length * 0.45), CLOTHES[n].color));
      hung[n].visible = folded[n].visible = false;
    }
    return (line = { group, hung, folded });
  }
  function buildWash(group) {
    return { group, held: [0, 1, 2].map((n) => cloth(group, n)) };
  }
  // Where piece n hangs: on the pole, a little to the side he stands on, so it clears the rest.
  function onPole(pose, stop, mesh) {
    const s = pose.stops.find((x) => x.spot && x.n === mesh.userData.n && x.kind !== 'fold');
    const dx = s.end.x - s.spot.x, dy = s.end.y - s.spot.y, l = Math.hypot(dx, dy) || 1;
    world(pose, s.spot, s.spot.h - 1, mesh.position);
    mesh.position.x += 7 * dx / l;
    mesh.position.z += 7 * dy / l;
    mesh.rotation.set(0, Math.atan2(-stop.along.y, stop.along.x), 0);
  }
  // The stack on the board: one on another, a little to the side of where he folds.
  function onStack(pose, stop, mesh, n) {
    world(pose, stop.spot, stop.spot.h + 1.4 + n * 2.6, mesh.position);
    mesh.position.x += stop.along.x * 24;
    mesh.position.z += stop.along.y * 24;
    mesh.rotation.set(0, root.rotation.y, 0);
  }
  // In a bundle in front of him.
  function bundle(mesh, n) {
    mesh.position.copy(carry);
    mesh.position.x += (n - 1) * 3;
    mesh.position.y += 8 + n * 2.5;
    mesh.rotation.set(-1.25, 0, (n - 1) * 0.3);
    mesh.scale.set(0.75, 0.38, 3);
  }
  const corner = (mesh, s, down) => {
    mesh.updateMatrix();
    hand.set(s * 11, down, 0).applyMatrix4(mesh.matrix);
  };
  function wash(prop, pose, weight) {
    const { i, stop, t } = stopAt(pose), left = washLine();
    const taking = pose.id === 'takein';
    local(carry, 0, 25, 100);
    for (let n = 0; n < 3; n++) left.hung[n].userData.n = n;
    // Which pieces are still out on the pole, and which are folded away.
    for (let n = 0; n < 3; n++) {
      const here = stop.kind === 'hang' && (n < stop.n || n === stop.n && t >= 3.6);
      const there = stop.kind === 'unpeg' && (n > stop.n || n === stop.n && t < 1.3);
      left.hung[n].visible = here || there || taking && stop.kind === 'unpeg' && i === 0 && t === 0;
      if (left.hung[n].visible) onPole(pose, stop, left.hung[n]);
      left.folded[n].visible = stop.kind === 'fold' && t >= 4 * n + 3.4;
      if (left.folded[n].visible) onStack(pose, stop, left.folded[n], n);
    }
    let hands = weight, active = null, down = 0;
    for (let n = 0; n < 3; n++) {
      const held = prop.held[n];
      held.scale.set(1, 1, 1);
      const inArms = stop.kind === 'load' ? t >= 2.2 : stop.kind === 'hang' ? n > stop.n || n === stop.n && t < 3.6 :
        stop.kind === 'unpeg' ? n < stop.n || n === stop.n && t >= 1.3 : t < 4 * n + 3.4;
      held.visible = inArms;
      if (inArms) bundle(held, n);
    }
    if (stop.kind === 'load') {
      // Down to the door, then up with the wash in both arms.
      planned(pose, stop.spot, stop.spot.h, to);
      const up = ramp(t, 2.3, 3.8), out = ramp(t, 0.6, 1.8);
      at.copy(carry).lerp(to, out * (1 - up));
      bend(at.y + root.position.y, weight);
      for (const held of prop.held) if (held.visible) held.position.lerp(at, 1 - up);
      hands = weight * ramp(t, 0.2, 1);
      both((s) => hand.copy(at).setX(at.x + s * 12), hands, 0.4);
      return;
    }
    if (stop.kind === 'hang' || stop.kind === 'unpeg') {
      const n = stop.n, held = prop.held[n], hanging = stop.kind === 'hang';
      // 0 in the bundle .. 1 on the pole.
      const raised = hanging ? ramp(t, 1, 3) : 1 - ramp(t, 1.3, 2.8);
      planned(pose, stop.spot, stop.spot.h - 2, to);
      to.z += 6;
      if (held.visible && t > 0) {
        bundle(held, n);
        held.position.lerp(to, raised);
        held.rotation.set(-1.25 * (1 - raised), (Math.atan2(-stop.along.y, stop.along.x) - root.rotation.y) * raised, 0);
        held.scale.set(0.75 + 0.25 * raised, 0.38 + 0.62 * raised, 3 - 2 * raised);
      }
      // The hands go with the top of the piece, and come back empty of it.
      at.copy(carry).lerp(to, hanging ? raised * (1 - ramp(t, 4.4, 5.6)) : ramp(t, 0, 1.2) * (1 - ramp(t, 1.3, 2.8)));
      both((s) => hand.copy(at).setX(at.x + s * 12), weight, 0.55);
      return;
    }
    // Folding: each piece is laid flat on the board, halved, halved again and put on the pile.
    const n = Math.min(2, Math.floor(t / 4)), u = t - 4 * n, held = prop.held[n];
    planned(pose, stop.spot, stop.spot.h + 1, to);
    const laid = ramp(u, 0, 1), half = ramp(u, 1.2, 2), narrow = ramp(u, 2.2, 2.9);
    if (held.visible) {
      down = 1;
      bundle(held, n);
      at.copy(to);
      at.z -= 30 - 12 * half;
      held.position.lerp(at, laid);
      held.rotation.set(-1.25 - 0.32 * laid, 0, (n - 1) * 0.3 * (1 - laid));
      held.scale.set(0.75 + 0.25 * laid - 0.35 * narrow, 0.38 + 0.62 * laid - 0.5 * half, 3 - 2 * laid);
      active = held;
    }
    bend(105, weight);
    if (active && down) both((s) => corner(active, s, -CLOTHES[n].length), weight, 0.35);
    else both((s) => hand.copy(carry).setX(s * 14), weight * (1 - ramp(t, 11, 12)), 0.2);
  }

  // ---- the bedding ----
  const QUILT = { w: 92, d: 150 };
  let quilt = null;
  function bedding(pose, bed) {
    if (quilt) return quilt;
    const geometry = new T.PlaneGeometry(QUILT.w, QUILT.d, 10, 18);
    geometry.rotateX(-Math.PI / 2);
    const mesh = part(scene(), geometry, 0x8aa9c9, 0, 0, 0, { flatShading: true, side: T.DoubleSide });
    mesh.name = 'house-quilt';
    mesh.frustumCulled = false;
    const k2 = bed.d / 2 - QUILT.d / 2 + 2;
    world(pose, { x: bed.x + bed.tail.x * k2, y: bed.y + bed.tail.y * k2 }, bed.h + 1.6, mesh.position);
    mesh.rotation.y = -bed.angle;
    const rest = Float32Array.from(geometry.attributes.position.array);
    return (quilt = { mesh, rest, rumple: -1, lift: -1 });
  }
  // rumple 0..1: how creased; lift (cm): how far the foot end is raised in the shake.
  function shape(q, rumple, lift) {
    if (Math.abs(q.rumple - rumple) < 1e-3 && Math.abs(q.lift - lift) < 0.05) return;
    q.rumple = rumple;
    q.lift = lift;
    const position = q.mesh.geometry.attributes.position, rest = q.rest;
    for (let i = 0; i < position.count; i++) {
      const x = rest[3 * i], z = rest[3 * i + 2], tail = clamp(z / (QUILT.d / 2));
      const crease = 3.5 + 3.5 * Math.sin(x * 0.17 + z * 0.09) + 2.5 * Math.sin(z * 0.21 - x * 0.05);
      position.setXYZ(i, x + rumple * 5 * Math.sin(z * 0.08),
        rumple * Math.max(0, crease) + lift * tail * tail, z - rumple * 16 * tail);
    }
    position.needsUpdate = true;
  }
  function buildBed(group) { return { group }; }
  function bed(prop, pose, weight) {
    const { stop, t } = stopAt(pose), q = bedding(pose, stop.bed);
    q.mesh.visible = true;
    const shaking = stop.kind === 'shake';
    const hands = weight * ramp(t, 0.3, 1.3) * (1 - ramp(t, stop.kind === 'shake' ? 8.4 : 6.4, stop.kind === 'shake' ? 9.6 : 7.6));
    const lift = shaking ? (46 * (ramp(t, 1.8, 3) - ramp(t, 3.4, 4.4)) + 24 * (ramp(t, 5.2, 6) - ramp(t, 6.3, 7.2))) * weight : 0;
    const rumple = shaking ? 1 - 0.45 * ramp(t, 3.4, 4.6) - 0.25 * ramp(t, 6.3, 7.4) : 0.3 * (1 - ramp(t, 1.6, 5.8));
    shape(q, rumple, lift);
    planned(pose, stop.spot, stop.spot.h + 5 + lift, to);
    // Smoothing: the hands push out along the quilt and draw back, twice.
    const glide = shaking ? 0 : Math.sin((t - 1.3) * 2.4) * ramp(t, 1.3, 2) * (1 - ramp(t, 5.6, 6.4));
    bend(stop.spot.h + 5 + lift, hands);
    edge.copy(to);
    edge.z -= 12 * glide;
    if (hands > 0) both((s) => hand.copy(edge).setX(edge.x + s * (shaking ? 22 : 14)), hands, shaking ? 0.6 : 0.12);
    prop.group.userData.off = [null];
  }
  return { buildWash, wash, buildBed, bed };
}
