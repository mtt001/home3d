// A friendly man at home, not a mannequin: while he stands or sits with nothing to do, his weight rests
// on one leg and moves to the other, his elbows soften, now and then a small gesture, and his eyes go to
// a dog that comes near or barks, to the viewer or out of the window. Only numbers live here; avatar_rig
// puts them on the bones. Nothing is allocated per frame.

export const REST = 1;          // s he must have had nothing to do before it starts
export const FADE_IN = 1.5, FADE_OUT = .3;
export const GESTURES = ['clasp', 'pocket', 'window'];
const GAP = 12;                 // s at least between two gestures
const HOLD = { clasp: 7, pocket: 8, window: 3.5 };
const RISE = { clasp: 1.2, pocket: 1, window: .8 };
const NECK_LAG = .25;           // s the head follows the eyes

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

// What there is to look at from where he stands (plan cm): a window of the room he is in, and the tree
// while it is up (`christmas_tree.js` shows it by the season). `room` is that room's extent: x0, y0, x1, y1.
export const WINDOWS = [
  { x: 783, y: -7, z: 155, room: [578, -14, 945, 648] },   // 客廳臨街窗
  { x: 163, y: -73, z: 150, room: [0, -74, 330, 365] },    // 臥室1凸窗
  { x: 500, y: -7, z: 150, room: [330, -14, 578, 365] },   // 和室窗
];
export const TREE_AT = { x: 905, y: 334, z: 120, room: WINDOWS[0].room };
const SIGHT_TURN = 1.15, SIGHT_NECK = .95, SIGHT_FAR = 520, EYE = 160;

/** Fill `out` with the head turn (rad, left positive) and nod to the window and the tree, or null. */
export function sightsFrom(x, y, heading, tree, out) {
  const sin = Math.sin(heading), cos = Math.cos(heading);
  out.window = out.tree = null;
  for (let i = 0; i <= WINDOWS.length; i++) {
    const at = i < WINDOWS.length ? WINDOWS[i] : tree ? TREE_AT : null;
    if (!at || x < at.room[0] || y < at.room[1] || x > at.room[2] || y > at.room[3]) continue;
    const dx = at.x - x, dy = at.y - y, far = Math.hypot(dx, dy);
    let turn = -Math.atan2(cos * dx + sin * dy, sin * dx - cos * dy);
    if (far > SIGHT_FAR || far < 40 || Math.abs(turn) > SIGHT_TURN) continue;
    turn = clamp(turn, -SIGHT_NECK, SIGHT_NECK);   // the eyes make up the rest
    const pitch = clamp(Math.atan2(EYE - at.z, far), -.2, .35);
    if (i < WINDOWS.length) { out.window = turn; out.windowPitch = pitch; }
    else { out.tree = turn; out.treePitch = pitch; }
  }
  return out;
}

export function createRelaxed(seed = 0x51ab) {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a, b) => a + (b - a) * random();

  // Standing: `side` +1 is all the weight on the left leg. Feet: outward turn (rad) and lift (cm).
  const out = {
    k: 0, side: 1, turnL: 0, turnR: 0, liftL: 0, liftR: 0, gesture: null, g: 0,
    seatK: 0, leanX: 0, leanZ: 0, footF: [0, 0], footS: [0, 0], footLift: [0, 0],
    attention: 0, headYaw: 0, headPitch: 0, eyeYaw: 0, cheer: 0, look: 'ahead'
  };
  let rest = 0, level = 0;
  let want = 1, from = 1, move = 1, hold = between(8, 14), turned = 1;
  let since = between(3, 8), age = 0, bag = 0;
  let seatLevel = 0, seatWait = between(6, 12), seatMove = 1, foot = 0;
  let leanFromX = 0, leanFromZ = 0, leanToX = 0, leanToZ = 0, footFromF = 0, footFromS = 0, footToF = 0, footToS = 0;
  let lookLeft = 0, wasNear = false, windowSide = 1, yawNow = 0, pitchNow = 0, lagYaw = 0, lagPitch = 0;
  const SPLAY = .12, FREE = .1;   // rad: both toes a little out, the resting foot more

  function standing(dt) {
    hold -= dt;
    if (move >= 1 && hold <= 0) { from = out.side; want = -want; move = 0; hold = between(8, 20); }
    if (move < 1) move = Math.min(1, move + dt / 2.2);
    out.side = from + (want - from) * ease(move);
    // A foot turns only while it is unloaded: it is lifted a little, turned and set down again.
    if (move >= 1) turned = Math.min(1, turned + dt / .6);
    else turned = 0;
    const freeLeft = want < 0 ? 1 : 0;
    const t = ease(turned), lift = .35 * Math.sin(Math.PI * turned);
    out.turnL = SPLAY + FREE * (freeLeft ? t : 1 - t);
    out.turnR = SPLAY + FREE * (freeLeft ? 1 - t : t);
    // Only the foot that becomes free moves; the other keeps its turn until it is the free one.
    if (freeLeft) { out.turnR = SPLAY + FREE * (1 - t); out.liftL = turned < 1 ? lift : 0; out.liftR = 0; }
    else { out.turnL = SPLAY + FREE * (1 - t); out.liftR = turned < 1 ? lift : 0; out.liftL = 0; }
  }

  function gestures(dt, free, sights) {
    if (out.gesture) {
      age += dt;
      const name = out.gesture, rise = RISE[name], end = rise * 2 + HOLD[name];
      out.g = age < rise ? ease(age / rise) : ease((end - age) / rise);
      if (age >= end) { out.gesture = null; out.g = 0; since = 0; }
      return;
    }
    since += dt;
    if (free && since > GAP + bag) {
      out.gesture = GESTURES[(random() * GESTURES.length) | 0];
      // No window in view: he does not gaze at a blank wall.
      if (out.gesture === 'window' && sights && sights.window == null) out.gesture = 'pocket';
      windowSide = random() < .5 ? -1 : 1;
      age = 0; bag = between(0, 10);
    }
  }

  // Where he looks. `dog` / `viewer`: head turn (rad, left positive) from straight ahead, or null.
  function gaze(dt, dog, dogPitch, barked, viewer, viewerPitch, sights) {
    const near = dog != null;
    lookLeft -= dt;
    if (near && (!wasNear || barked)) { out.look = 'dog'; lookLeft = between(3, 6); }
    else if (lookLeft <= 0) {
      const r = random(), was = out.look;
      if (was !== 'ahead') { out.look = 'ahead'; lookLeft = between(2, 5); }
      else if (near && r < .55) { out.look = 'dog'; lookLeft = between(2.5, 5); }
      else if (sights?.tree != null && r < .7) { out.look = 'tree'; lookLeft = between(2.5, 5); }
      else if (viewer != null && r < .85) { out.look = 'viewer'; lookLeft = between(2.5, 4.5); }
      else { out.look = 'ahead'; lookLeft = between(2, 5); }
    }
    wasNear = near;
    let yaw = 0, pitch = 0, cheer = 0;
    if (out.gesture === 'window') {
      yaw = (sights?.window ?? .65 * windowSide) * out.g;
      pitch = (sights?.window != null ? sights.windowPitch : -.05) * out.g;
    }
    else if (out.look === 'tree' && sights?.tree != null) { yaw = sights.tree; pitch = sights.treePitch; cheer = .6; }
    else if (out.look === 'dog' && near) { yaw = dog; pitch = dogPitch; cheer = 1; }
    else if (out.look === 'viewer' && viewer != null) { yaw = viewer; pitch = viewerPitch; cheer = .75; }
    out.eyeYaw = yaw;
    out.cheer += (cheer - out.cheer) * (1 - Math.exp(-dt * 2.5));
    const lag = 1 - Math.exp(-dt / NECK_LAG), head = 1 - Math.exp(-dt * 5);
    lagYaw += (yaw - lagYaw) * lag; lagPitch += (pitch - lagPitch) * lag;
    yawNow += (lagYaw - yawNow) * head; pitchNow += (lagPitch - pitchNow) * head;
    out.headYaw = yawNow; out.headPitch = pitchNow;
  }

  function seated(dt) {
    seatWait -= dt;
    if (seatMove >= 1 && seatWait <= 0) {
      seatMove = 0; seatWait = between(9, 20);
      leanFromX = out.leanX; leanFromZ = out.leanZ;
      leanToX = between(-.045, .04); leanToZ = between(-.03, .03);
      foot = random() < .5 ? 0 : 1;
      footFromF = out.footF[foot]; footFromS = out.footS[foot];
      footToF = between(-4, 9); footToS = between(-1.5, 3);
    }
    out.footLift[0] = out.footLift[1] = 0;
    if (seatMove >= 1) return;
    seatMove = Math.min(1, seatMove + dt / 1.4);
    const s = ease(seatMove);
    out.leanX = leanFromX + (leanToX - leanFromX) * s;
    out.leanZ = leanFromZ + (leanToZ - leanFromZ) * s;
    out.footF[foot] = footFromF + (footToF - footFromF) * s;
    out.footS[foot] = footFromS + (footToS - footFromS) * s;
    out.footLift[foot] = 2.2 * Math.sin(Math.PI * seatMove);
  }

  /**
   * `mode`: 'stand', 'sit' or null (walking, steered, or something needs the body or hands).
   * `dog`, `viewer`: head turns towards them or null; `barked`: a dog near him has just barked.
   * `cap`: the most that may remain of it under a scene that is taking him over.
   */
  return function relaxed(dt, mode, dog = null, dogPitch = 0, barked = false, viewer = null, viewerPitch = 0, cap = 1, sights = null) {
    if (!(dt > 0)) return out;
    rest = mode ? rest + dt : 0;
    const on = mode && rest > REST;
    level = clamp(level + (mode === 'stand' && on ? dt / FADE_IN : -dt / FADE_OUT), 0, 1);
    seatLevel = clamp(seatLevel + (mode === 'sit' && on ? dt / FADE_IN : -dt / FADE_OUT), 0, 1);
    // A scene that takes him over at full weight has him at once, as fast as it takes him.
    level = Math.min(level, cap); seatLevel = Math.min(seatLevel, cap);
    out.k = ease(level); out.seatK = ease(seatLevel);
    if (level > 0) standing(dt);
    gestures(dt, mode === 'stand' && out.k >= 1, sights);
    // Cut short: what is under way fades with `k`, and the next one waits its turn again.
    if (!out.k && out.gesture) { out.gesture = null; out.g = 0; since = 0; }
    if (seatLevel > 0) seated(dt);
    if (mode) gaze(dt, dog, dogPitch, barked, viewer, viewerPitch, sights);
    else { wasNear = false; out.look = 'ahead'; lookLeft = 0; out.cheer *= Math.max(0, 1 - dt / FADE_OUT); }
    out.attention = Math.max(out.k, out.seatK);
    return out;
  };
}
