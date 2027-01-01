import { restingHands, createLap, LAP_CURL } from './life_seated.js';
import { freeHandRest } from './owner_daily_stance.js';
import { phoneSupport } from './standing_work.js';
// Small everyday activities on top of the household routine: 喝水, 接電話, 聽音樂.
// Silent on purpose: no ring and no music are played. Poses are in the avatar frame
// (s: to his right, f: forward, h: above the floor, cm); props are simple shapes.
import { findPath } from './fpv_path.js';
import { approach } from './life_transition.js';
import { vesselGrip } from './life_grip.js';
import { HOUSE, isHouse, houseStation } from './life_house.js';
import { houseRig } from './life_house_rig.js';

/** `lasts`: seconds he does it before the routine carries on. `head`: how far he looks down. */
export const DAILY = {
  drink: { label: '喝水 Drinking water', lasts: 18, head: 0.1 },
  phone: { label: '接電話 On the phone', lasts: 30, head: 0 },
  music: { label: '聽音樂 Listening to music', lasts: 90, head: 0.04 },
  towel: { label: '擦汗 Wiping sweat', lasts: 7, head: 0.06 },
  ...HOUSE,
};
export const isDaily = (id) => Object.hasOwn(DAILY, id);
export const lasts = (id) => DAILY[id]?.lasts ?? 180;

// Camera, relative to where he faces: [angle, radius, eye height, aim height, aim ahead].
export const dailyShots = {
  drink: [1.25, 112, 154, 110, 22],
  phone: [0.62, 235, 176, 95, 12],
  music: [0.5, 140, 130, 92, 14],
  towel: [-0.6, 135, 165, 130, 6],   // from his left: the wiping arm does not cover his face
  vacuum: [0.85, 165, 205, 55, 42],   // from above his shoulder: head, both hands and face
  trash: [-1.3, 135, 155, 90, 18],
  wipe: [0.65, 175, 175, 68, 30],
  tidy: [0.95, 165, 185, 70, 32],
  laundry: [1.15, 170, 185, 118, 22],   // along the narrow balcony, beside him
  takein: [1.15, 170, 185, 118, 22],
  bed: [0.9, 180, 175, 55, 40],
};

const clamp = (x) => Math.max(0, Math.min(1, x));
export const smooth = (x) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};
/** 0 → 1 between a and b, back to 0 between c and d. */
export const span = (t, a, b, c, d) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));

/** The glass of water, in seconds since he reached the counter. */
export function drinkBeat(t) {
  return {
    hands: span(t, 0.2, 1.4, 14.2, 15.4), // both hands on glass and bottle
    bottle: span(t, 0.2, 1.4, 5.6, 6.8), // the left hand stays with the bottle
    lift: span(t, 1.7, 2.8, 4.8, 5.8), // bottle off the counter
    tip: span(t, 2.4, 3.0, 4.4, 5.0), // bottle tipped
    stream: span(t, 2.9, 3.1, 4.3, 4.5),
    raise: span(t, 6.6, 8.2, 12.0, 13.6), // glass to his lips
    tilt: span(t, 7.6, 8.8, 11.7, 12.9),
    water: smooth((t - 3) / 1.5) * (1 - 0.9 * smooth((t - 8.6) / 3)),
  };
}
// He talks in short bursts and listens in between: only while talking does the free hand move.
const TALK = [[4.5, 8], [11, 13.5], [16.5, 20], [23, 25.5]];
export function phoneBeat(t) {
  const talk = TALK.reduce((sum, [a, b]) => sum + span(t, a, a + 0.6, b - 0.6, b), 0);
  return {
    ringing: t < 2.4,
    up: span(t, 2.2, 3.6, 26.5, 28.2),
    talk,
    wave: talk * Math.sin(t * 4.3),
    nod: Math.sin(t * 1.9) * span(t, 8, 9, 22, 23) * (1 - talk),
  };
}
/** A small towel across his forehead: up, two strokes, down. */
export function towelBeat(t) {
  return { up: span(t, 0.3, 1.5, 5.2, 6.4), wipe: Math.sin((t - 1.5) * 2.6) * span(t, 1.3, 1.8, 4.8, 5.3) };
}
export function musicBeat(t) {
  const beat = t * Math.PI * 2 * 1.4; // 84 a minute
  return { nod: Math.sin(beat), tap: Math.max(0, Math.sin(beat)) };
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const toward = (a, b) => Math.atan2(b.x - a.x, a.y - b.y);
const offset = (item, x, y) => {
  const a = item.angle || 0;
  return { x: item.x + x * Math.cos(a) - y * Math.sin(a), y: item.y + x * Math.sin(a) + y * Math.cos(a) };
};

/** Where he does it, from the edited layout. Music uses the sofa (see owner_life station). */
export function dailyStation(id, items, nav, start, options={}) {
  if (isHouse(id)) return houseStation(id, items, nav, start, options);
  const visible = items.filter((i) => !i.hidden && i.visible !== false);
  const byId = (name) => visible.find((i) => i.id === name);
  const make = (item, end, path, yaw, more) => ({
    id, itemId: item.id, anchor: { x: item.x, y: item.y, angle: item.angle || 0 },
    path: approach(nav, start, path, yaw, false), seat: undefined, yaw, end, focus: item, height: item.h, ...more,
  });
  const route = (from, to) => (distance(from, to) < 5 ? [] : findPath(nav, from, to));
  if (id === 'drink') {
    const item = byId('廚房-7');
    if (!item) return null;
    for (const gap of [23, 27, 31]) {
      const goal = offset(item, 0, -item.d / 2 - gap);
      if (!nav.free(goal.x, goal.y)) continue;
      const path = route(start, goal), end = path.at(-1) || start;
      if (distance(end, goal) <= 7) return make(item, end, path, toward(end, item), {});
    }
    return null;
  }
  if (id === 'towel') {
    // Right where he stands, facing as he does: after exercise there is nowhere to go first.
    const yaw = start.yaw || 0;
    return make({ x: start.x, y: start.y, h: 0 }, { x: start.x, y: start.y }, [], yaw, { itemId: null,
      focus: { x: start.x + 60 * Math.sin(yaw), y: start.y - 60 * Math.cos(yaw) } });
  }
  if (id === 'phone') {
    // He answers in the living room and walks a few steps there and back.
    const item = byId('客廳-4');
    if (!item) return null;
    for (const [x, y] of [[0, item.d / 2 + 55], [0, -item.d / 2 - 55], [item.w / 2 + 55, 0], [-item.w / 2 - 55, 0]]) {
      const goal = offset(item, x, y);
      if (!nav.free(goal.x, goal.y)) continue;
      const path = route(start, goal), end = path.at(-1) || start;
      if (distance(end, goal) > 7) continue;
      for (const turn of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
        const yaw = toward(end, item) + turn;
        const far = { x: end.x + 75 * Math.sin(yaw), y: end.y - 75 * Math.cos(yaw) };
        if (!nav.free(far.x, far.y)) continue;
        const out = findPath(nav, end, far), there = out.at(-1);
        if (!there || distance(there, far) > 7 || pathLength(end, out) > 110) continue;
        const back = findPath(nav, there, end);
        if (!back.length) continue;
        return make(item, end, path, yaw, {
          legs: [
            { at: 8.5, path: out, end: there, yaw },
            { at: 15, path: back, end: back.at(-1), yaw: yaw + Math.PI },
          ],
        });
      }
    }
  }
  return null;
}
export function pathLength(from, path) {
  let total = 0;
  for (const q of path) {
    total += distance(from, q);
    from = q;
  }
  return total;
}

/** Push the next leg into the queue he walks, at a strolling pace. True when he sets off. */
export function takeLeg(scene, pose, elapsed) {
  const leg = scene.legs?.[scene.leg ?? 0];
  if (!leg || elapsed < leg.at || !scene.path || scene.path.length) return false;
  scene.leg = (scene.leg ?? 0) + 1;
  scene.path.pace = scene.pace ?? 45;
  scene.path.push(...leg.path.map((p) => ({ ...p })));
  scene.end = pose.end = leg.end;
  scene.yaw = pose.yaw = leg.yaw;
  pose.leg = scene.leg;
  return true;
}

export function dailyRig(T, root, arms, model) {
  const head = model?.getObjectByName('Head'), spine = model?.getObjectByName('Abdomen');
  const foot = model?.getObjectByName('FootR');
  const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const Q = () => new T.Quaternion();
  const basis = (x, y, z) => Q().setFromRotationMatrix(new T.Matrix4().makeBasis(v(...x), v(...y), v(...z)));
  // Fingers forward, palms facing each other; the phone hand has its fingers up.
  const wrapR = basis([0, -1, 0], [0, 0, -1], [1, 0, 0]);
  const wrapL = basis([0, 1, 0], [0, 0, -1], [-1, 0, 0]);
  const phoneGoal = v(), phoneAxis = v(), phonePole = v(), phoneQ = Q(), phonePalm = Q(), phoneTurn = Q();
  const restHands = restingHands(T,root), lap = createLap(T,root);
  const phoneFan = [-1.40, -1.00, -0.52, -0.08];
  const atEar = basis([0, 0, -1], [0, 1, 0], [1, 0, 0]);
  wrapR.premultiply(Q().setFromAxisAngle(v(0, 1, 0), 0.4));
  wrapL.premultiply(Q().setFromAxisAngle(v(0, 1, 0), -0.4));
  const frame = { hands: [Q(), Q()] };
  const other = { hands: frame.hands };
  vesselGrip(T, frame, [0.346, 0.181, 0.13, 0.271], 0.82, 2.44, -0.75);
  vesselGrip(T, other, [0.346, 0.181, 0.13, 0.271], 0.82, 2.44, 0.75, 0);
  const material = (color, more) => new T.MeshStandardMaterial({ color, roughness: 0.45, ...more });
  const part = (parent, geometry, color, x = 0, y = 0, z = 0, more) => {
    const m = new T.Mesh(geometry, material(color, more));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const props = new Map();
  function build(id) {
    const group = new T.Group();
    group.name = 'daily-' + id;
    const prop = { group };
    if (id === 'drink') {
      const glass = (prop.glass = new T.Group());
      glass.name = 'daily-glass';
      part(glass, new T.CylinderGeometry(4.4, 4, 10, 24, 1, true), 0xcfe8f2, 0, 0, 0,
        { transparent: true, opacity: 0.38, side: T.DoubleSide, depthWrite: false });
      part(glass, new T.CylinderGeometry(4, 4, 0.6, 24), 0xcfe8f2, 0, -4.7, 0, { transparent: true, opacity: 0.6 });
      part(glass, new T.TorusGeometry(4.4, 0.22, 6, 24), 0xeaf7ff, 0, 5, 0).rotation.x = Math.PI / 2;
      prop.water = part(glass, new T.CylinderGeometry(4, 3.8, 7, 20), 0x6db8e8, 0, 0, 0, { transparent: true, opacity: 0.65 });
      const bottle = (prop.bottle = new T.Group());
      bottle.name = 'daily-bottle';
      part(bottle, new T.CylinderGeometry(3.6, 3.6, 18, 20), 0x9fd0ea, 0, -2, 0, { transparent: true, opacity: 0.75 });
      part(bottle, new T.CylinderGeometry(1.5, 3.6, 4, 20), 0x9fd0ea, 0, 9, 0, { transparent: true, opacity: 0.75 });
      part(bottle, new T.CylinderGeometry(1.7, 1.7, 1.6, 16), 0x1f6f95, 0, 11.6, 0);
      part(bottle, new T.CylinderGeometry(3.66, 3.66, 5, 20, 1, true), 0xfff3dc, 0, -3, 0);
      prop.stream = part(group, new T.CylinderGeometry(0.45, 0.6, 1, 8), 0x8fd0f5, 0, 0, 0, { transparent: true, opacity: 0.8 });
      group.add(glass, bottle);
    } else if (id === 'towel') {
      const towel = (prop.towel = new T.Group());
      towel.name = 'daily-towel';
      part(towel, new T.BoxGeometry(13, 7, 1.6), 0xf4f7fa);
      part(towel, new T.BoxGeometry(13.1, 1.2, 1.7), 0x2f8fb8, 0, -2);
      group.add(towel);
    } else if (id === 'phone') {
      const phone = (prop.phone = new T.Group());
      phone.name = 'daily-phone';
      part(phone, new T.BoxGeometry(7.2, 14.6, 0.9), 0x1d242c);
      part(phone, new T.BoxGeometry(2.2, 2.2, 0.3), 0x55626f, 1.8, 5.2, 0.55);
      group.add(phone);
    } else {
      // Headphones: the reason he nods along, with no sound from the page.
      const set = (prop.set = new T.Group());
      set.name = 'daily-headphones';
      group.add(set);
      part(set, new T.TorusGeometry(10.4, 0.8, 8, 32, Math.PI), 0x26333f).scale.y = 1.4;
      for (const side of [-1, 1]) {
        part(set, new T.CylinderGeometry(3.4, 3.4, 2.6, 20), 0x1f6f95, side * 10.4, 0, 0).rotation.z = Math.PI / 2;
      }
    }
    root.add(group);
    return prop;
  }
  const target = v(), at = v(), q = Q(), lean = Q(), tilt = Q(), rot = Q(), mouth = v(), lip = v(), a = v(), b = v();
  const X = v(1, 0, 0), Z = v(0, 0, 1);
  const stats = { R: 0, L: 0 };   // cm between each held prop and its place in the palm
  let currentId = null;
  // A point of the avatar frame (s right, f forward, h over the floor) in root units.
  const local = (out, s, f, h) => out.set(s, h - root.position.y, -f);
  const inHead = (out, x, y, z) => root.worldToLocal(head.localToWorld(out.set(x, y, z)));
  const palmAt = (side, out) => {
    const palm = arms.sides[side].palm;
    return palm ? root.worldToLocal(palm.getWorldPosition(out)) : null;
  };
  function reach(side, point, hand, weight, options) {
    q.copy(root.quaternion).multiply(hand);
    frame.hands[side === 'R' ? 1 : 0].copy(q);
    arms.reachTo(root.localToWorld(target.copy(point)), side, {
      weight, hand: q,
      wristLimits: currentId === 'drink' ? { flexion: 74.5, extension: 69.5, side: 29.5 } : currentId === 'phone' ? { flexion: 74.5, extension: 69.5, side: 21.2 } : null,
      ...options,
    });
  }
  const turnBody = (bone, axis, angle) => {
    if (bone && angle) arms.turn(bone, lean.setFromAxisAngle(at.copy(axis).applyQuaternion(root.quaternion), angle));
  };

  function drink(prop, t, weight, x, z, yaw) {
    const beat = drinkBeat(t);
    const w = weight * beat.hands;
    // The counter stays where it is while his body sways: its frame is the station's.
    const onCounter = (out, s, f, h) => {
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw)) return local(out, s, f, h);
      out.set(x + s * Math.cos(yaw) + f * Math.sin(yaw), h, z + s * Math.sin(yaw) - f * Math.cos(yaw));
      return root.worldToLocal(out);
    };
    const glassRest = onCounter(v(), 13, 30, 87.3), bottleRest = onCounter(v(), -12, 33, 93);
    turnBody(spine, X, -0.2 * w * (1 - smooth(beat.raise * 1.6)));
    tilt.setFromAxisAngle(X, 0.8 * beat.tilt);
    // Right palm: beside the glass; at the lips the near rim sits on the lower lip.
    // Roll the palm around the far side as he lifts the glass. The
    // elbow can hang below the wrist while all four pads stay in reach.
    const h=beat.raise;
    const px=8+4.17*h-4.67*h*h,dy=2.19+1.04*h-2.93*h*h,pz=.64-.60*h+.15*h*h;
    const turn=1.43*h;
    const contact=prop.glass.userData;
    contact.raise=h;contact.turn=turn;contact.held=weight*span(t,.85,1.4,14.2,14.75);
    const dx=px*Math.cos(turn)+pz*Math.sin(turn),dz=pz*Math.cos(turn)-px*Math.sin(turn);
    const palm = v(dx, dy, dz).add(glassRest);
    if (head) {
      inHead(lip, 0, -0.0257, 0.254);
      lip.sub(at.set(-dx, 5-dy, 4.4-dz).applyQuaternion(tilt));
      palm.lerp(lip, beat.raise);
      palm.z -= 3 * Math.sin(Math.PI * beat.raise) * smooth(beat.raise * 8);
    }
    rot.copy(wrapR).premultiply(tilt);
    // The wrist alignment axis reverses near the lips. Ease out the
    // redundant elbow swivel before the rim gets there, keeping the grip.
    reach('R', palm, rot, w, { relax: 0.35 * (1 - smooth(beat.raise * 1.4)), tuck: 0.5 * weight });
    arms.grip('R', 0.62 * w);
    frame.grasp(arms, w, w);
    const held = palmAt('R', a);
    const lifted = beat.raise > 0.001;
    prop.glass.quaternion.copy(tilt);
    if (held && lifted) {
      prop.glass.position.copy(at.set(-dx, -dy, -dz).applyQuaternion(tilt).add(held));
      // Set down exactly, not merely nearly.
      prop.glass.position.lerp(glassRest, 1 - smooth(beat.raise * 60));
    } else prop.glass.position.copy(glassRest);
    if (held && w > 0.99) stats.R = prop.glass.position.distanceTo(at.copy(held).add(v(-dx, -dy, -dz).applyQuaternion(tilt)));
    // Left palm: round the bottle; tipped, its mouth comes over the glass.
    const tip = -1.75 * beat.tip;
    // Pour diagonally from the far side of the glass so the supporting
    // elbow need not fold against the ribs to keep the wrist straight.
    rot.setFromAxisAngle(Z, tip).premultiply(lean.setFromAxisAngle(v(0,1,0),-.55*beat.tip));
    mouth.copy(glassRest).add(at.set(-1.2, 13, 0));
    const center = v().copy(mouth).sub(at.set(0, 12, 0).applyQuaternion(rot));
    center.lerp(v().copy(bottleRest).add(at.set(0, 12 * beat.lift, 0)), 1 - smooth(beat.tip));
    const wl = weight * beat.bottle;
    const left = v().copy(center).sub(at.set(5.8, 0, 0).applyQuaternion(rot));
    q.copy(wrapL).premultiply(rot);
    reach('L', left, lean.copy(q), wl, { relax: 0.3, tuck: 0.4 * weight });
    arms.grip('L', 0.62 * wl);
    other.grasp(arms, wl, wl);
    const hand = palmAt('L', b);
    prop.bottle.quaternion.copy(rot);
    if (hand && (beat.lift > 0.001 || beat.tip > 0.001)) {
      prop.bottle.position.copy(at.set(5.8, 0, 0).applyQuaternion(rot).add(hand));
      prop.bottle.position.lerp(bottleRest, 1 - smooth(beat.lift * 8));
    } else prop.bottle.position.copy(bottleRest);
    if (hand && wl > 0.99) stats.L = prop.bottle.position.distanceTo(at.set(5.8, 0, 0).applyQuaternion(rot).add(hand));
    const level = Math.max(0.02, beat.water);
    prop.water.visible = beat.water > 0.02;
    prop.water.scale.y = level;
    prop.water.position.y = -4.4 + 3.5 * level;
    prop.stream.visible = beat.stream > 0.01;
    if (prop.stream.visible) {
      mouth.copy(at.set(0, 12.4, 0).applyQuaternion(rot).add(prop.bottle.position));
      const floor = prop.glass.position.y - 4.4 + 7 * level;
      const length = Math.max(0.5, mouth.y - floor);
      prop.stream.position.set(mouth.x, mouth.y - length / 2, mouth.z);
      prop.stream.scale.set(beat.stream, length, beat.stream);
    }
  }

  function phone(prop, t, weight) {
    const beat = phoneBeat(t);
    const w = weight * beat.up;
    const [s,f,h] = freeHandRest('L');
    arms.reachTo(root.localToWorld(local(v(),s,f,h)), 'L',
      { weight: w, tuck: .8, relax: .65, elbowOut: -.35 });
    turnBody(head, Z, -0.11 * w);
    turnBody(head, X, -0.04 * beat.nod * w - 0.22 * (beat.ringing ? smooth((t - 1) / 0.5) : 0) * weight);
    // His right ear, in Head bind units; the phone lies flat against it.
    const ear = head ? inHead(v(), -0.21, 0.064, 0.06) : local(v(), 10, 0, 155);
    rot.copy(atEar).premultiply(tilt.setFromAxisAngle(X, 0.45));
    // The phone and the fingers sit outside the ear, with the screen facing it.
    const center = v(4.2, -2.5, 0).add(ear);
    const palm = v().copy(center).sub(at.set(-1, 12, -3.7).applyQuaternion(rot));
    const pocket = local(v(), 22, 3, 80);
    const from = v().copy(pocket).lerp(palm, beat.up);
    // Keep the wrist in front of the chest as it passes the chin.
    from.z -= 32 * Math.sin(Math.PI * beat.up);
    from.y -= 9 * Math.sin(Math.PI * beat.up);
    from.x -= 6 * Math.sin(Math.PI * beat.up);
    const hand = Q().copy(wrapR).slerp(rot, beat.up);
    const on = weight * smooth(beat.up * 3);
    // The upper arm hangs beside the ribs while the forearm rises to the ear.
    phonePole.set(-.15 + .08 * phoneSupport(t), -2, -1.1 * smooth((beat.up - .8) / .2)).applyQuaternion(root.quaternion);
    // Only once the arm has folded: near his pocket the arm hangs along this pole and the elbow swapped sides.
    reach('R', from, hand, on, {
      relax: 0.6 * beat.up, tuck: 0.9 * on, elbowOut: -0.15 * (1 - beat.up),
      palmWeight: smooth(beat.up * 1.4), bend: phonePole, bendWeight: on, shoulderFollow: false,
    });
    arms.grip('R', 0.60 * on, 2.0, 0, 0.7 * on);
    const palmBone = arms.sides.R.palm;
    if (palmBone && on > 0) {
      phoneAxis.set(0, 0, 1).applyQuaternion(palmBone.getWorldQuaternion(phonePalm));
      for (let f = 0; f < 4; f++) {
        const rootJoint = arms.sides.R.fingers[f]?.[0];
        if (rootJoint) arms.turn(rootJoint, phoneTurn.setFromAxisAngle(phoneAxis, phoneFan[f] * on));
      }
    }
    if (on > 0) {
      // Follow the opposite edge with the thumb, pivoting at its web.
      phoneQ.copy(rot);
      root.localToWorld(phoneGoal.set(-3.8, 0, -0.7).applyQuaternion(phoneQ).add(center));
      arms.aimThumb('R', phoneGoal, on);
    }
    const held = palmAt('R', a);
    if (held) {
      // The phone follows the hand that is drawn, which lags the asked turn near the pocket.
      arms.sides.R.palm.getWorldQuaternion(hand).premultiply(root.getWorldQuaternion(q).invert());
      prop.phone.position.copy(at.set(-1, 12, -3.7).applyQuaternion(hand).add(held));
      prop.phone.quaternion.copy(hand);
    }
    prop.phone.visible = on > 0.5;
    if (held && w > 0.99) stats.R = prop.phone.position.distanceTo(center);
    // The free hand hangs beside the thigh while he listens; it comes up in small turns of the wrist as he explains.
    const speak = weight * smooth(beat.talk);
    // The relaxed hand hangs outside the shirt before the talking gesture.
    reach("L", local(v(), -24, 7, 84), wrapL, weight-speak, {palmWeight:0, tuck:.5});
    if (speak > 0) {
      const to = local(v(), -18 + 3 * beat.wave, 21 + 2 * Math.cos(t * 2.1), 102 + 4 * beat.wave);
      const open = Q().setFromAxisAngle(Z, -0.5 - 0.25 * beat.wave).multiply(wrapL);
      reach('L', to, open, speak, { relax: 0.5, tuck: 0.6 * speak });
    }
    arms.grip('L', .12 * w + .06 * speak, 2.5, 0, 0, weight * (1 - speak));
  }

  function towel(prop, t, weight) {
    const beat = towelBeat(t);
    const w = weight * beat.up;
    turnBody(head, X, 0.06 * w);
    const brow = head ? inHead(v(), 0.09 * beat.wipe, 0.244, 0.26) : local(v(), 0, 12, 162);
    rot.copy(atEar).premultiply(tilt.setFromAxisAngle(v(0, 1, 0), -1.1));
    const rest = local(v(), 20, 8, 84);
    const palm = v().copy(brow).add(at.set(8, 0, -1));
    const from = v().copy(rest).lerp(palm, beat.up);
    from.z -= 12 * Math.sin(Math.PI * beat.up);
    const on = weight * smooth(beat.up * 3);
    reach('R', from, Q().copy(wrapR).slerp(rot, beat.up), on, { relax: 0.4, tuck: 0.3 * on, palmWeight: smooth(beat.up * 1.4) });
    arms.grip('R', 0.35 * on);
    const held = palmAt('R', a);
    if (held) prop.towel.position.copy(held).add(at.set(-6, -0.5, -0.5).multiplyScalar(beat.up));
    prop.towel.visible = on > 0.5;
  }
  function music(prop, t, weight, seated) {
    const beat = musicBeat(t);
    turnBody(head, X, -0.07 * beat.nod * weight);
    turnBody(head, Z, 0.03 * Math.sin(t * Math.PI * 1.4) * weight);
    turnBody(foot, X, 0.16 * beat.tap * weight);
    // One hand lies farther along the thigh; the other settles loosely
    // nearer the hip. Both palms meet the fabric.
    const hands=restHands(t,seated?.restChoice??1);
    for (const [i,side] of ['L','R'].entries()) {
      const rest=seated?.rests?.[i];
      const choice=seated?.restChoice??1;
      const atRest=rest&&lap(i,choice,at,choice===2?null:hands[i])?at:rest?at.set(rest[0],rest[1],rest[2]):local(at,i?12:-12,17,14+root.position.y);
      // `reach` turns a hand with his body itself, and restingHands already did.
      arms.reachTo(root.localToWorld(atRest), side, { weight, hand: hands[i], relax: 0,
        bend:phonePole.set(i?.15:-.15,-1,.2).applyQuaternion(root.quaternion), bendWeight:weight });
      arms.grip(side, 0, 2.5, 0, 0, weight, 0, LAP_CURL);
    }
    if (head) {
      inHead(prop.set.position, 0, 0.054, 0.04);
      head.getWorldQuaternion(prop.set.quaternion);
      prop.set.quaternion.premultiply(root.getWorldQuaternion(q).invert());
    }
    prop.set.visible = weight > 0.5;
  }

  let house;
  function animate(pose, x, z, yaw, seated) {
    const { id, t, weight } = pose;
    currentId = id;
    if (isHouse(id)) {
      root.updateWorldMatrix(true, false);
      house ??= houseRig(T, { root, arms, v, part, local, reach, turnBody, inHead, head, spine, wrapR, wrapL, frame, other, stats });
      const group = house(pose, weight);
      group.visible = weight > 0.05;
      return group;
    }
    if (!props.has(id)) props.set(id, build(id));
    const prop = props.get(id);
    prop.group.visible = true;
    root.updateWorldMatrix(true, false);
    if (id === 'drink') {
      drink(prop, t, weight, x, z, yaw);
      prop.group.visible = weight > 0.05;
    } else if (id === 'towel') towel(prop, t, weight);
    else if (id === 'phone') phone(prop, t, weight);
    else music(prop, t, weight, seated);
    return prop.group;
  }
  animate.restore = () => {
    house?.rest();
    frame.restore();
    other.restore();
  };
  animate.stats = stats;
  return animate;
}
