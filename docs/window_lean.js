import {command,distance,afterReceipt} from './command_feedback.js';
// Openable windows: a sliding-sash builder, a sash/lean sequencer and the "lean out and look" action.
// Window data lives in WINDOW_SPECS (one row per opening name) so other windows can reuse it.
// Plan coordinates are cm; `along` runs from the opening's (x0,y0) to (x1,y1), `inset` points into the room.
import {advanceOwner} from './owner_play.js';
import {createNav} from './fpv_nav.js';
import {findMapPath} from './fpv_map_path.js';
import {createWindowTogether,CAMERA as TOGETHER,OUT_OF_SHOT} from './window_together.js';

export const WINDOW_SPECS = {
  // Owner photo 2026-12-17 (living window): dark-bronze aluminium, left sash frosted, right sash clear,
  // fixed transom strip above, brown wooden venetian blind at the head, curtain on the right.
  // The LiDAR opening is 248 cm; the photographed sash pair is the left 186 cm, the rest is a fixed
  // pane hidden behind the gathered curtain and the wire rack.
  '客廳臨街窗': {
    inside: 1,
    frame: '#4b3f33', handle: '#2c2621', frost: '#dfe5e4', blindColor: '#6e5139',
    span: 186,
    sashes: [
      {from: 0, to: 95, glass: 'frost', track: -1},
      {from: 91, to: 186, glass: 'clear', track: 1, slide: -70, pull: 'right'}
    ],
    blind: {from: -2, to: 188, dropRatio: .7},
    curtainId: '客廳-6', curtainKeep: .5,
    // Only the armchair blocks the approach. Square it and push it back only for the duration of the visit.
    moveAside: [{id: '客廳-1', angle: 0, dx: 0, dy: 20}],
    // Owner path: stand in front of the pull, step along with the sash, then lean in the gap.
    reachAt: {along: 165, inset: 44}, slideTo: {along: 140, inset: 44}, lean: {along: 150, inset: 32},
    approach: {along: 150, inset: 70},
    // Bounds the leaning body must respect (railing 38 cm outside the wall line, top 112 cm).
    railOut: 38, railTop: 112,
    dogSeats: [{id: '狗-1', along: 108, inset: 88}, {id: '狗-2', along: 196, inset: 92}],
    eye: {pitchDeg: -45, yawDeg: 8},
    camera: {along: 290, inset: 300, height: 205, target: {along: 140, inset: -10, height: 120}}
  }
};

const clamp01 = t => Math.max(0, Math.min(1, t));
const ramp = t => { t = clamp01(t); return t * t * (3 - 2 * t); };

/** Window-local geometry shared by the builder, the sequencer and the bounds tests. */
export function windowGeometry(o, spec) {
  const dx = o.x1 - o.x0, dy = o.y1 - o.y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const s = spec.inside ?? 1, nx = -uy * s, ny = ux * s;
  const sill = o.sill, top = o.top, bandH = (top - sill) * (o.upperBandRatio || 1 / 3), railH = o.middleRail || 10;
  const upperBottom = top - bandH, lowerTop = upperBottom - railH;
  const moving = spec.sashes.find(x => x.slide) || null;
  const gapFrom = moving ? (moving.slide < 0 ? moving.to + moving.slide : moving.from) : 0;
  const gapTo = moving ? (moving.slide < 0 ? moving.to - 2 : moving.from + moving.slide) : 0;
  return {
    L, ux, uy, nx, ny, sill, top, bandH, railH, upperBottom, lowerTop, midY: (upperBottom + lowerTop) / 2,
    sillTop: sill + 4, halfT: (o.t || 15) / 2, gapFrom, gapTo, moving,
    plan: (along, inset = 0) => ({x: o.x0 + ux * along + nx * inset, y: o.y0 + uy * along + ny * inset}),
    // Inverse: plan point -> {along, inset}.
    local: p => ({along: (p.x - o.x0) * ux + (p.y - o.y0) * uy, inset: (p.x - o.x0) * nx + (p.y - o.y0) * ny}),
    yawIn: Math.atan2(-nx, ny) // owner yaw that faces out of the window (advanceOwner convention)
  };
}

/**
 * Sliding sash: 'closed' -> 'opening' -> 'open' -> 'closing' -> 'closed'.
 * offset() is the travel in cm (0 .. openCm), eased at both ends.
 */
export function createSashState({openCm = 70, speed = 50} = {}) {
  let state = 'closed', travel = 0;
  const api = {
    get state() { return state; },
    get travel() { return travel; },
    get fraction() { return travel / openCm; },
    offset() { return openCm * ramp(travel / openCm); },
    open() { if (state === 'closed' || state === 'closing') state = 'opening'; return state; },
    close() { if (state === 'open' || state === 'opening') state = 'closing'; return state; },
    step(dt) {
      const d = Math.max(0, dt) * speed;
      if (state === 'opening') { travel = Math.min(openCm, travel + d); if (travel >= openCm) state = 'open'; }
      else if (state === 'closing') { travel = Math.max(0, travel - d); if (travel <= 0) state = 'closed'; }
      return api.offset();
    },
    reset() { state = 'closed'; travel = 0; }
  };
  return api;
}

const OPEN_PHASES = ['walk', 'curtain', 'reach', 'slide', 'release', 'lean', 'look'];
/**
 * The whole action as a pure state machine (no THREE): walk to the window, draw the curtain,
 * grip the pull, slide the sash open, lean out and look; close() runs it backwards.
 * tick(dt) returns one reused snapshot: sash cm, curtain 0..1, hand/grip weights for the pull,
 * rest weight for both hands on the sill, lean 0..1, eye (camera at the owner's eyes) and the
 * owner's {along, inset} stand point.
 */
export function createWindowLean(spec, {openCm, speed = 50} = {}) {
  const travel = openCm ?? Math.abs(spec.sashes.find(s => s.slide)?.slide || 70);
  const sash = createSashState({openCm: travel, speed});
  let phase = 'idle', t = 0, leanFrom = 0, closing = false;
  const out = {phase: 'idle', sash: 0, curtain: 0, hand: 0, grip: 0, rest: 0, lean: 0, eye: false, along: 0, inset: 0, walking: false};
  const go = p => { phase = p; t = 0; };
  const lerp = (a, b, k) => a + (b - a) * k;
  const api = {
    get phase() { return phase; },
    get busy() { return phase !== 'idle'; },
    get closing() { return closing; },
    get sash() { return sash; },
    start() { if (phase !== 'idle') return false; closing = false; go('walk'); return true; },
    arrived() { if (phase === 'walk') go('curtain'); else if (phase === 'leave') { closing = false; go('idle'); } },
    close() {
      if (phase === 'idle' || closing) return false;
      closing = true;
      if (phase === 'walk') { go('leave'); return true; }
      if (phase === 'lean' || phase === 'look') { leanFrom = out.lean; go('unlean'); }
      else if (phase === 'curtain') go('curtainBack');
      else { sash.close(); go(sash.travel > 0 ? 'reachBack' : 'curtainBack'); }
      return true;
    },
    cancel() { sash.reset(); closing = false; go('idle'); api.tick(0); },
    tick(dt) {
      dt = Math.max(0, dt || 0); t += dt;
      out.eye = false; out.walking = false;
      let hand = 0, grip = 0, rest = 0, lean = 0, curtain = 1, pos = spec.lean;
      const ph = phase, tt = t;
      switch (phase) {
        case 'idle': curtain = 0; break;
        case 'walk': curtain = 0; out.walking = true; pos = spec.reachAt; break;
        case 'curtain': curtain = ramp(t / .7); pos = spec.reachAt; if (t >= .7) go('reach'); break;
        case 'reach': hand = ramp(t / .6); grip = ramp((t - .35) / .25); pos = spec.reachAt; if (t >= .6) { sash.open(); go('slide'); } break;
        case 'slide': sash.step(dt); hand = grip = 1; pos = null; if (sash.state === 'open') go('release'); break;
        case 'release': hand = 1 - ramp(t / .45); grip = 1 - ramp(t / .2); pos = spec.slideTo; if (t >= .45) go('lean'); break;
        // Duck first (head below the transom rail before it reaches the wall), then step up to the sill.
        case 'lean': lean = ramp((t - .15) / 1.3); rest = ramp((t - .3) / 1.0); pos = null; if (t >= 1.75) go('look'); break;
        case 'look': lean = rest = 1; out.eye = true; break;
        case 'unlean': lean = leanFrom * (1 - ramp((t - .35) / .9)); rest = 1 - ramp(t / .8); pos = null; if (t >= 1.25) go('reachBack'); break;
        case 'reachBack': hand = ramp(t / .55); grip = ramp((t - .3) / .25); pos = spec.slideTo; if (t >= .55) { sash.close(); go('slideBack'); } break;
        case 'slideBack': sash.step(dt); hand = grip = 1; pos = null; if (sash.state === 'closed') go('releaseBack'); break;
        case 'releaseBack': hand = 1 - ramp(t / .4); grip = 1 - ramp(t / .2); pos = spec.reachAt; if (t >= .4) go('curtainBack'); break;
        case 'curtainBack': curtain = 1 - ramp(t / .7); pos = spec.reachAt; if (t >= .7) go('leave'); break;
        case 'leave': curtain = 0; out.walking = true; pos = spec.reachAt; break;
      }
      // Stand point: follows the pull while sliding, moves into the gap while leaning.
      const kk = sash.fraction;
      if (ph === 'slide' || ph === 'slideBack') pos = {along: lerp(spec.reachAt.along, spec.slideTo.along, kk), inset: spec.reachAt.inset};
      else if (ph === 'lean') pos = {along: lerp(spec.slideTo.along, spec.lean.along, ramp(tt / .5)), inset: lerp(spec.slideTo.inset, spec.lean.inset, ramp((tt - 1.0) / .7))};
      else if (ph === 'unlean') pos = {along: lerp(spec.lean.along, spec.slideTo.along, ramp((tt - .4) / .8)), inset: lerp(spec.lean.inset, spec.slideTo.inset, ramp(tt / .35))};
      out.phase = phase; out.sash = sash.offset(); out.curtain = curtain; out.hand = hand; out.grip = grip;
      out.rest = rest; out.lean = lean; out.along = pos.along; out.inset = pos.inset;
      return out;
    }
  };
  return api;
}
export const WINDOW_OPEN_PHASES = OPEN_PHASES;

/**
 * Simple articulated body for bounds checks (cm, window-local: along / inset / height).
 * Feet stay put; the trunk pivots at the waist joint (hipH, the rig's Abdomen) by lean*maxLean radians.
 */
export function leanBodyPoints(g, stand, lean, {hipH = 81.5, trunk = 50, neck = 16, head = 10, shoulder = 17, maxLean = 0.8} = {}) {
  const a = lean * maxLean, s = Math.sin(a), c = Math.cos(a);
  const at = (r, lateral = 0) => ({along: stand.along + lateral, inset: stand.inset - r * s, h: hipH + r * c});
  const chest = at(trunk * .75), sh = trunk, headR = trunk + neck + head;
  return {
    feet: [{along: stand.along - 11, inset: stand.inset, h: 0}, {along: stand.along + 11, inset: stand.inset, h: 0}],
    hips: at(0), chest, shoulders: [at(sh, -shoulder), at(sh, shoulder)],
    head: at(headR), headTop: at(headR + head),
    // Front of the belly at sill height, ahead of the bending joint (rig: about 22 cm when fully bent).
    belly: {along: stand.along, inset: stand.inset - 22, h: g.sillTop}
  };
}

/** Bounds a leaning body must respect; returns a list of violations (empty = OK). */
export function leanViolations(g, spec, pts, {radius = 11} = {}) {
  const bad = [];
  const innerFace = g.halfT; // wall interior face, inset from the wall line
  const check = (name, p, r = 0) => {
    if (p.inset - r < innerFace) {
      // Through the opening: between the jambs of the gap, above the sill and below the transom rail.
      if (p.along - r < g.gapFrom || p.along + r > g.gapTo) bad.push(`${name} clips the sash/jamb (along ${p.along.toFixed(1)})`);
      if (p.h - r < g.sillTop) bad.push(`${name} below the sill (${p.h.toFixed(1)})`);
      if (p.h + r > g.lowerTop) bad.push(`${name} hits the transom rail (${p.h.toFixed(1)})`);
      if (p.inset - r < -spec.railOut) bad.push(`${name} past the railing (${p.inset.toFixed(1)})`);
    }
  };
  check('head', pts.head, radius);
  check('headTop', pts.headTop, 4);
  for (const [i, s] of pts.shoulders.entries()) check('shoulder' + i, s, 6);
  check('chest', pts.chest, 10);
  if (pts.belly.inset < innerFace) bad.push('belly inside the wall');
  for (const f of pts.feet) if (f.inset < innerFace + 8) bad.push('foot against the wall');
  return bad;
}

// ---------- geometry ----------
/**
 * Builds the window from its spec with the caller's `piece(len,h,t,mat,px,py,y,ang)` helper
 * (plan coordinates). Every part is a plain mesh so the wall-height slider can rescale it.
 */
export function buildSlidingWindow(T, {o, spec, piece, ang, clearMat}) {
  const g = windowGeometry(o, spec);
  const frame = new T.MeshStandardMaterial({color: spec.frame, roughness: .38, metalness: .22});
  const handleMat = new T.MeshLambertMaterial({color: spec.handle});
  // Fine etched grain and diffuse daylight without another scene pass.
  const grain = new Uint8Array(128 * 128 * 4);
  let seed = 913;
  for (let i = 0; i < grain.length; i += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    const row = Math.floor(i / 512);
    const col = (i / 4) % 128;
    const edge = Math.min(row,127-row,col,127-col);
    const daylight = 26*row/127 - 38*Math.exp(-edge/5);
    grain.fill(192 + daylight + (seed >>> 27), i, i + 3);
    grain[i + 3] = 255;
  }
  const map = new T.DataTexture(grain,128,128);
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const frost = new T.MeshLambertMaterial({color: spec.frost, map, emissive: '#424846',
    transparent: true, opacity: .975, depthWrite: false});
  const clear = clearMat || new T.MeshLambertMaterial({color: '#d7e7ec', transparent: true, opacity: .12, depthWrite: false});
  const meshes = [];
  const bar = (len, h, t, mat, along, inset, y) => {
    const p = g.plan(along, inset);
    const m = piece(len, h, t, mat, p.x, p.y, y, ang);
    if (mat.transparent) m.castShadow = false;
    meshes.push(m); return m;
  };
  const {L, sill, top, bandH, railH, upperBottom, lowerTop, midY} = g, depth = (o.t || 15) + 2, span = spec.span;
  bar(L, 4, depth, frame, L / 2, 0, sill + 2);                 // sill
  bar(L, 4, depth, frame, L / 2, 0, top - 2);                  // head
  bar(L, railH, depth + 1, frame, L / 2, 0, midY);             // transom rail
  for (const u of [2, L - 2]) bar(4, top - sill, depth, frame, u, 0, (sill + top) / 2);
  bar(4, lowerTop - sill, depth, frame, span + 2, 0, (sill + lowerTop) / 2); // fixed-pane mullion
  for (const u of [span / 2, span + 2]) bar(3, bandH, 6, frame, u, 0, (upperBottom + top) / 2);
  for (const [a, b] of [[4, span / 2], [span / 2, span], [span + 2, L - 4]]) bar(b - a, bandH - 4, 1.2, clear, (a + b) / 2, 0, (upperBottom + top) / 2);
  bar(L - span - 8, lowerTop - sill - 4, 1.2, clear, (span + 4 + L - 4) / 2, -1, (sill + 4 + lowerTop) / 2);
  const sashes = [];
  const sashH = lowerTop - sill - 4, y0 = sill + 4, yc = y0 + sashH / 2;
  for (const s of spec.sashes) {
    const w = s.to - s.from, c = (s.from + s.to) / 2, n = s.track * 2.4, parts = [];
    const mat = s.glass === 'frost' ? frost : clear;
    parts.push(bar(w - 5, sashH - 6, 1, mat, c, n, yc));
    for (const u of [s.from + 1.6, s.to - 1.6]) parts.push(bar(3.2, sashH, 3.2, frame, u, n, yc));
    for (const y of [y0 + 1.8, lowerTop - 1.8]) parts.push(bar(w, 3.6, 3.2, frame, c, n, y));
    // Glazing bead highlights travel with each sash, inside its own track.
    const bead = new T.MeshLambertMaterial({color:'#998671'});
    for (const y of [y0 + 3.4, lowerTop - 3.4])
      parts.push(bar(w - 6.4, .48, .45, bead, c, n + 1.7, y));
    for (const u of [s.from + 3, s.to - 3])
      parts.push(bar(.48, sashH - 7, .45, bead, u, n + 1.7, yc));
    let pull = null;
    if (s.slide) {
      const pu = s.pull === 'left' ? s.from + 4.2 : s.to - 4.2;
      pull = bar(1.8, 18, 2.2, handleMat, pu, n + s.track * 2.8, yc + 4);
      parts.push(pull);
      parts.push(bar(4.5, 1.6, 2, handleMat, s.pull === 'left' ? s.to - 1.6 : s.from + 1.6, n + s.track * 2.4, yc + 8)); // crescent lock
    }
    sashes.push({spec: s, parts, pull, base: parts.map(m => ({x: m.position.x, z: m.position.z}))});
  }
  const moving = sashes.find(s => s.spec.slide);
  let current = 0;
  function setSash(cm) {
    if (!moving || cm === current) return;
    current = cm;
    for (let i = 0; i < moving.parts.length; i++) {
      const m = moving.parts[i], b = moving.base[i];
      m.position.x = b.x + g.ux * cm; m.position.z = b.z + g.uy * cm;
    }
  }
  return {geometry: g, meshes, sashes, setSash, get pull() { return moving?.pull || null; }, get sash() { return current; }};
}

/** Brown wooden venetian blind, raised to the transom; origin = top centre, slats along +X. */
export function buildVenetianBlind(T, {width, drop, color}) {
  const grp = new T.Group(); grp.name = 'venetian blind';
  const wood = new T.MeshLambertMaterial({color}), cordMat = new T.MeshLambertMaterial({color: '#d9d2c3'});
  const n = Math.max(4, Math.round((drop - 6) / 2.6));
  const slats = new T.InstancedMesh(new T.BoxGeometry(width, .35, 4.6), wood, n);
  const m = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), .55), p = new T.Vector3(), s = new T.Vector3(1, 1, 1);
  for (let i = 0; i < n; i++) { p.set(0, -5 - i * 2.6, 0); slats.setMatrixAt(i, m.compose(p, q, s)); }
  slats.castShadow = true; grp.add(slats);
  const box = (w, h, d, mat, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), mat); b.position.set(x, y, z); grp.add(b); return b; };
  box(width + 2, 4.5, 6, wood, 0, -2.2, 0);                 // head rail
  box(width, 1.6, 5, wood, 0, -drop, 0);                     // bottom rail
  for (const x of [-width * .36, 0, width * .36]) box(.25, drop, .25, cordMat, x, -drop / 2, 2.4); // ladder cords
  box(.3, 80, .3, cordMat, width / 2 - 6, -drop - 40, 3);   // lift cord
  box(1.2, 4, 1.2, cordMat, width / 2 - 6, -drop - 81, 3);  // cord tassel
  return grp;
}

// ---------- runtime ----------
// Clearance around the owner's approach and sash positions in the chair's local frame.
// Would this chair, on its own place, touch someone standing at `p`? (cm)
export function onPlaceOf(f, p, room = 20) {
  if (!f) return false;
  const c = Math.cos(f.angle || 0), s = Math.sin(f.angle || 0), dx = p.x - f.x, dy = p.y - f.y;
  return Math.hypot(Math.max(0, Math.abs(dx*c + dy*s) - f.w/2), Math.max(0, Math.abs(dy*c - dx*s) - f.d/2)) < room;
}
export function windowMoves(items, spec, geometry, locked) {
  const moves = new Map();
  for (const move of spec.moveAside || []) {
    const f = items.find(item => item.id === move.id);
    if (!f || f.category !== 'armchair' || locked(f.id)) continue;
    const c = Math.cos(f.angle || 0), s = Math.sin(f.angle || 0);
    for (const pose of [spec.approach, spec.reachAt, spec.slideTo, spec.lean]) {
      const p = geometry.plan(pose.along, pose.inset);
      const dx = p.x - f.x, dy = p.y - f.y;
      const u = Math.max(0, Math.abs(dx*c + dy*s) - f.w/2);
      const v = Math.max(0, Math.abs(dy*c - dx*s) - f.d/2);
      if (Math.hypot(u,v) < 18) { moves.set(f.id, move); break; }
    }
  }
  return moves;
}

/**
 * The way from where he stands to the window. Pushing the armchair aside can shut him in (just up
 * from the daybed or the folding chair): then he steps out first, with the furniture as it stands.
 */
export function approachPath(movedNav, homeNav, start, goal, M) {
  const arrives = path => !!path?.length && Math.hypot(path.at(-1).x - goal.x, path.at(-1).y - goal.y) <= 45;
  const direct = findMapPath(movedNav, start, goal, M);
  if (arrives(direct)) return direct;
  const from = homeNav.nearestFree(start);
  for (let r = 20; r <= 200; r += 20) for (let k = 0; k < 16; k++) {
    const p = {x: from.x + Math.cos(k * Math.PI / 8) * r, y: from.y + Math.sin(k * Math.PI / 8) * r};
    if (!homeNav.free(p.x, p.y) || !movedNav.free(p.x, p.y)) continue;
    const rest = findMapPath(movedNav, p, goal, M);
    if (!arrives(rest)) continue;
    const out = findMapPath(homeNav, from, p, M);
    if (out?.length && Math.hypot(out.at(-1).x - p.x, out.at(-1).y - p.y) < 12) return [...out, ...rest];
  }
  return null;
}

const LABEL_OPEN = '🪟 開窗看外面', LABEL_CLOSE = '關窗';

/**
 * Wires the action into the page: a button (normal and FPV views), a tap on the window in FPV,
 * the walking owner (display avatar), arm reach / lean on the rig, the sash, curtain, dogs and
 * the eye-view camera. Call tick(dt) after dog play's tick and render(dt) before controls.update.
 */
export function installWindowLean({T, host, camera, controls, fpv, groups, cx, cy, M, getItems = () => [], isFurnitureLocked = () => false, built, spec, getBrain, toast, canvas, curtainApi = null}) {
  const g = built.geometry, seq = createWindowLean(spec);
  const ui = document.createElement('div'); ui.className = 'window-lean';
  ui.innerHTML = `<style>
    .window-lean{position:absolute;right:10px;top:166px;z-index:41}
    .window-lean[hidden],.street-mode .window-lean,.fpv-hud-sleep .window-lean{display:none}
    .window-lean button{font:600 15px system-ui;color:#22343f;background:#f4fbfdf5;border:1px solid #2b5a6e30;border-radius:14px;min-height:44px;padding:0 12px;box-shadow:0 2px 8px #0b263320;touch-action:manipulation}
    .window-lean button[aria-pressed=true]{background:#1d5a73;color:white}
    .fpv-active .window-lean{top:262px;right:14px}
    @media(max-width:699px){.fpv-active .window-lean{top:212px}}
    @media(max-height:540px){.window-lean,.fpv-active .window-lean{top:115px;right:125px}}
  </style><button type="button" aria-pressed="false">${LABEL_OPEN}</button>`;
  host.append(ui);
  const btn = ui.querySelector('button');
  const seated = new Set(), seats = new Map();
  let headHidden = null, eyeWanted = true, standOnly = false, newYearGather = false;
  let actor = null, saved = null, headBone = null, seatsSent = false, eyeOn = false, ownerYaw = g.yawIn;
  const curtain = {group: null, base: null, axis: new T.Vector3(), width: 0};
  const handle = new T.Vector3(), eye = new T.Vector3(), dir = new T.Vector3(), fwd = new T.Vector3(), tmp = new T.Vector3();
  const sillL = new T.Vector3(), sillR = new T.Vector3();
  const reachL = {side: 'L', target: sillL, weight: 0, style: 'rest'}, reachR = {side: 'R', target: sillR, weight: 0, style: 'rest'};
  const pullReach = {side: 'R', target: handle, weight: 0, style: 'grip', grip: 0};
  const gesture = {reaches: [], lean: 0};
  // A reach can switch between equivalent elbow solutions near full extension.
  // Limit the drawn arm rotations during the window task so the hands follow
  // that change over several frames.
  let armRoot=null,armHistory=[];
  gesture.smoothArms=(dt,walking)=>{
    const root=fpv.avatarRoot;
    if(!root)return;
    if(root!==armRoot){
      armRoot=root;armHistory=[];
      root.traverse(b=>{
        if(b.isBone&&/^(upperarm|lowerarm|palm)[.]?[lr]$/i.test(b.name))
          armHistory.push({bone:b,previous:b.quaternion.clone()});
      });
    }
    for(const {bone,previous} of armHistory){
      const angle=previous.angleTo(bone.quaternion),limit=10*Math.min(dt,.1);
      if(!walking&&angle>limit)bone.quaternion.slerp(previous,1-limit/angle);
      previous.copy(bone.quaternion);
    }
    root.updateMatrixWorld(true);
  };
  // 一起看窗外: the dogs come to his feet; he stands rather than leans, and the camera stays outside his head.
  const beside = createWindowTogether({T, g, brain: () => getBrain?.(), groups, cx, cy});
  let together = false, walkingView = false, composed = false, inShot = false;
  let dogsStarted=false, lastPlaced=null;
  // Once the viewer steers, leave the view in their hands for this visit.
  const hiddenChairs = new Map();
  const steer = () => { if (seq.busy && together) { composed=false; inShot=false; chairVisibility(false); fpv.restoreOcclusion?.(); } };
  const pointers = new Map();
  window.addEventListener('pointerdown', e => {
    if(e.target!==canvas)return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>1)steer();
  },true);
  window.addEventListener('pointermove', e => {
    const p=pointers.get(e.pointerId);
    if(p && Math.hypot(e.clientX-p.x,e.clientY-p.y)>8)steer();
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(type,e=>pointers.delete(e.pointerId),true);
  window.addEventListener('wheel',e=>{if(e.target===canvas)steer();},{capture:true,passive:true});
  window.addEventListener('home3d:walk-look',steer);
  window.addEventListener('home3d:walk-manual',()=>{if(seq.busy&&walkingView)cancel();});
  function chairVisibility(hide) {
    const items=getItems() || [];
    for(const id of OUT_OF_SHOT) {
      const old=hiddenChairs.get(id), group=groups.get(id);
      if(old && old!==group) { old.visible=items.find(f=>f.id===id)?.visible ?? true; hiddenChairs.delete(id); }
      if(!group) continue;
      if(hide) { group.visible=false; hiddenChairs.set(id,group); }
      else if(hiddenChairs.has(id)) { group.visible=items.find(f=>f.id===id)?.visible ?? true; hiddenChairs.delete(id); }
    }
  }
  const world = (along, inset, h, out) => { const p = g.plan(along, inset); return out.set(p.x - cx, h, p.y - cy); };
  const planOf = (along, inset) => g.plan(along, inset);

  function curtainSet(k) {
    // One curtain state (docs/living_curtain.js): the lean only adds a temporary pull-aside.
    if (typeof curtainApi?.setLeanPull === 'function') { curtainApi.setLeanPull(k); return; }
    const grp = groups.get(spec.curtainId);
    if (!grp) return;
    if (curtain.group !== grp) {
      curtain.group = grp; curtain.base = grp.position.clone(); curtain.scale = grp.scale.x;
      grp.updateMatrixWorld(true);
      curtain.width = new T.Box3().setFromObject(grp).getSize(tmp).x || 100;
      curtain.axis.set(1, 0, 0).applyQuaternion(grp.quaternion);
    }
    const s = 1 - (1 - spec.curtainKeep) * k;
    grp.scale.x = curtain.scale * s;
    grp.position.copy(curtain.base).addScaledVector(curtain.axis, curtain.width / 2 * (1 - s));
    if (k <= 0) { grp.position.copy(curtain.base); grp.scale.x = curtain.scale; curtain.group = null; }
  }
  // Furniture moved out of the way (runtime only: the layout data is untouched).
  let asideById = new Map();
  function moved(f) {
    const m = asideById.get(f.id);
    return m ? {...f, angle: m.angle ?? f.angle, x: f.x + (m.dx || 0), y: f.y + (m.dy || 0)} : f;
  }
  const aside = new Map();
  let chairK = 0, chairShown = 0, clearing = false, leaving = [], wayOut = null;
  function inTheWay(p) {
    let at = -1, near = 25;
    leaving.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < near) { near = d; at = i; } });
    const ahead = at < 0 ? [p] : [p, ...leaving.slice(at)];
    return [...asideById.keys()].some(id => { const f = getItems()?.find(f => f.id === id); return ahead.some(q => onPlaceOf(f, q)); });
  }
  function chairStep(dt) {
    chairK = Math.max(0, Math.min(1, chairK + (seq.busy ? 1 : -1) * dt / .9));
    const k = ramp(chairK);
    if (k === chairShown) return;
    chairShown = k;
    for (const m of asideById.values()) {
      const grp = groups.get(m.id); if (!grp) continue;
      let a = aside.get(m.id);
      if (!a || a.group !== grp) { a = {group: grp, x: grp.position.x, z: grp.position.z, ry: grp.rotation.y}; aside.set(m.id, a); }
      const ry = m.angle === undefined ? a.ry : -m.angle;
      grp.position.x = a.x + (m.dx || 0) * k; grp.position.z = a.z + (m.dy || 0) * k;
      grp.rotation.y = a.ry + (ry - a.ry) * k;
      if (k === 0) aside.delete(m.id);
    }
  }
  function findHead() {
    if (headBone) return headBone;
    fpv.avatarRoot?.traverse(n => { if (!headBone && n.isBone && /^head$/i.test(n.name)) headBone = n; });
    return headBone;
  }
  function frameThirdPerson() {
    const c = together ? TOGETHER : spec.camera, p = planOf(c.along, c.inset), q = planOf(c.target.along, c.target.inset);
    camera.position.set(p.x - cx, c.height, p.y - cy); controls.target.set(q.x - cx, c.target.height, q.y - cy); controls.update();
  }
  function enterEye() {
    if (eyeOn) return; eyeOn = true;
    saved = saved || {};
    Object.assign(saved, {minDistance: controls.minDistance, maxDistance: controls.maxDistance, enablePan: controls.enablePan,
      enableZoom: controls.enableZoom, maxPolarAngle: controls.maxPolarAngle, rotateSpeed: controls.rotateSpeed});
    controls.minDistance = .5; controls.maxDistance = 2; controls.enablePan = false; controls.enableZoom = false;
    controls.maxPolarAngle = Math.PI * .62; controls.rotateSpeed = .35;
    const pitch = spec.eye.pitchDeg * Math.PI / 180, yaw = ownerYaw + spec.eye.yawDeg * Math.PI / 180;
    // Look out of the window (owner forward) and down toward the courtyard and gate.
    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    if (findHead()) placeEye();
    controls.target.copy(camera.position).add(dir);
  }
  function leaveEye() {
    if (!eyeOn) return; eyeOn = false;
    const s = saved;
    Object.assign(controls, {minDistance: s.minDistance, maxDistance: s.maxDistance, enablePan: s.enablePan,
      enableZoom: s.enableZoom, maxPolarAngle: s.maxPolarAngle, rotateSpeed: s.rotateSpeed});
    frameThirdPerson();
  }
  function placeEye() {
    const head = findHead(); if (!head) return false;
    head.getWorldPosition(eye);
    fwd.set(Math.sin(ownerYaw), 0, -Math.cos(ownerYaw));
    // Head joint -> between the eyes (about 9 cm up, 11 cm forward), just past the face.
    eye.y += 9; eye.addScaledVector(fwd, 13);
    camera.position.copy(eye);
    return true;
  }

  function start(withDogs = false, options = {}) {
    standOnly = !!options.standOnly;
    newYearGather = !!options.newYearGather;
    // Chairs still aside for him are where this visit wants them.
    if (seq.busy || chairShown && !clearing) return;
    together = withDogs; clearing = false;
    const wasFPV = fpv.active;
    if (wasFPV) fpv.releaseOwner?.();   // up from whatever seat he is on, to where he sat down from
    const from = wasFPV ? fpv.playOwner : null;
    walkingView = wasFPV;
    composed = withDogs;
    const box = document.getElementById('showAvatar');
    if (box && !box.checked) box.checked = true;
    fpv.setDisplayAvatar(true);
    const startPoint = from || fpv.displayPoint;
    const goal = planOf(spec.approach.along, spec.approach.inset), stand = planOf(spec.reachAt.along, spec.reachAt.inset);
    // Plan with the furniture the owner moves aside (see spec.moveAside).
    const items = getItems() || [];
    asideById = windowMoves(items, spec, g, isFurnitureLocked);
    const movedNav = createNav(M, () => items.map(moved));
    movedNav.refresh();
    const homeNav = createNav(M, () => items); homeNav.refresh();
    const path = startPoint && approachPath(movedNav, homeNav, startPoint, goal, M);
    if (!path) { toast('主人走不到客廳窗邊，請先移開障礙物'); return; }
    path.push(stand);
    // Way back: retrace the path to the first point that is clear with the furniture in place.
    const back = [];
    for (let i = path.length - 1; i >= 0; i--) {
      back.push(path[i]);
      if (homeNav.free(path[i].x, path[i].y) && g.local(path[i]).inset > 150) break;
    }
    // Begun at the window (sent off and called back at once): this way out ends among the chairs. Add the last visit's.
    const end = back.at(-1);
    if (end && !homeNav.free(end.x, end.y) && wayOut) {
      let at = 0; wayOut.forEach((p, i) => { if (Math.hypot(p.x-end.x,p.y-end.y) < Math.hypot(wayOut[at].x-end.x,wayOut[at].y-end.y)) at = i; });
      back.push(...wayOut.slice(at));
    } else wayOut = back;
    actor = {position: {yaw: startPoint.yaw || 0, x: startPoint.x, y: startPoint.y}, path, walking: true, trail: [{...startPoint}], back};
    seq.start(); seatsSent = false;
    dogsStarted=false; lastPlaced=null;
    if(together) beside.stage();
    controls.autoRotate = false;
    if (!saved) saved = {};
    if (!walkingView) frameThirdPerson();
    else { fpv.syncOwner(actor.position, back); lastPlaced = {...actor.position}; }   // walked away from here, the visit ends
    sync();
  }
  function close() { if (seq.close()) sync(); }
  function cancel() {
    if (!seq.busy) return;
    // Sent elsewhere from the window: the chairs come back once he is past them.
    clearing = walkingView && fpv.active; leaving = [...actor.back];
    fpv.endOwnerSync?.();
    task?.fail("窗邊動作中斷"); reopen=false; beside.end(true); leaveEye(); seq.cancel(); built.setSash(0); curtainSet(0); releaseDogs(); actor = null; if(!(fpv.playGesture?.carrying||fpv.playGesture?.turningToPickup))fpv.setPlayActor(null);
    composed=false; inShot=false; if (!clearing) chairStep(1); chairVisibility(false); fpv.restoreOcclusion?.();
    sync();
  }
  function sync() {
    const busy = seq.busy;
    const text = busy ? (seq.closing ? '關窗中…' : LABEL_CLOSE) : LABEL_OPEN;
    if (btn.textContent === text) return;
    btn.textContent = text;
    btn.setAttribute('aria-pressed', String(busy && !seq.closing));
    btn.disabled = busy && seq.closing;
  }
  let last = -Infinity;
  let task, reopen=false;
  // host.homeTogether is how 「一起看窗外」 reaches the window from the menu and from what he is told.
  host.homeTogether = (options = {}) => command('together','主人和狗狗 → 窗邊',t=>afterReceipt(t,()=>{
    if(seq.busy){if(together&&!seq.closing)return t.done();return t.fail('先把窗關好再一起看');}
    task=t;t.stop=()=>{reopen=false;close();};start(true, options);
    if(!seq.busy)t.fail(chairShown?'家具復位中，請稍候':'主人走不到窗邊，請移開障礙物');
  }),'window');
  function openWindow(t) {
    task=t;
    t.stop=()=>{reopen=false;close();};
    if(seq.busy){reopen=!(together&&!seq.closing);close();return;}   // 關窗 on the way to 一起看窗外 only closes
    start();
    if(!seq.busy)t.fail(chairShown?'家具復位中，請稍候':'主人走不到窗邊，請移開障礙物');
  }
  // Voice requests specify a direction, even while the toggle is disabled
  // during the return trip. Reopen once the current close has finished.
  host.homeWindow = wanted => command(wanted?'open':'close',wanted?'主人 → 窗邊':'主人 → 關窗',t=>{
    if(wanted){
      if(seq.busy&&!seq.closing)return t.done();
      return afterReceipt(t,()=>openWindow(t));
    }
    if(!seq.busy)return t.done();
    task=t;t.stop=()=>{reopen=false;close();};reopen=false;close();
  },'window');
  const press = () => seq.phase==='look'
    ? command('close','主人 → 關窗',t=>{task=t;t.stop=cancel;close();},'window')
    : command('open','主人 → 窗邊',t=>afterReceipt(t,()=>openWindow(t)),'window');
  btn.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { e.preventDefault(); last = performance.now(); press(); } });
  btn.addEventListener('click', e => { if (!e.detail || performance.now() - last > 600) press(); });

  // FPV: a tap (not a drag) on the window glass within reach starts the action.
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  let down = null;
  canvas?.addEventListener('pointerdown', e => { down = {x: e.clientX, y: e.clientY, t: performance.now()}; });
  canvas?.addEventListener('pointerup', e => {
    if (!down || !fpv.active || seq.busy || !nearWindow()) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
    if (moved > 8) return;
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (curtainApi?.covers?.(ray)) return; // the tap lands on the curtain (it toggles itself)
    if (ray.intersectObjects(built.meshes.concat(built.sashes.flatMap(s => s.parts)), false).length) press();
  });
  function nearWindow() {
    const p = fpv.playOwner; if (!p) return false;
    const l = g.local(p);
    return l.inset > 0 && l.inset < 190 && l.along > -40 && l.along < g.L + 40;
  }

  function sendDogs() {
    const brain = getBrain?.(); if (!brain) return;
    seatsSent = true;
    seats.clear();
    for (const seat of spec.dogSeats) {
      // Dogs path round the furniture as it stands; sit at the nearest point they can reach.
      const at = brain.playPoint?.(planOf(seat.along, seat.inset)) || planOf(seat.along, seat.inset);
      const token = {};
      if (brain.playMove?.(seat.id, at, 90, token)) seats.set(seat.id, {...at, token});
    }
  }
  function holdDogs() {
    const brain = getBrain?.(); if (!brain) return;
    const owner = planOf(spec.lean.along, spec.lean.inset);
    for (const [id, at] of seats) {
      const pose = brain.poses?.find(p => p.id === id), seat = {id};
      if (pose && !seated.has(seat.id) && brain.ownsMove(at.token) && Math.hypot(pose.x - at.x, pose.y - at.y) < 25) {
        seated.add(seat.id);
        brain.playHold?.(seat.id, Math.atan2(owner.y - pose.y, owner.x - pose.x), 'sit', false, at.token);
      }
    }
  }
  // Only what this visit asked of them: ending everything dropped the dog he had just been asked to pick up.
  function releaseDogs() { if (seatsSent) for (const at of seats.values()) getBrain?.()?.playEnd?.(at.token); seatsSent = false; seated.clear(); }

  function tick(dt) {
    const blocked = document.body.classList.contains('journey-active');
    const hide = blocked || (fpv.active && !nearWindow());
    if (ui.hidden !== hide) ui.hidden = hide;
    beside.tick(dt);
    if (!seq.busy) {
      if (chairShown) {
        // However long he takes, a chair never comes back onto him or across his way out; past it, or seated, it does.
        const p = clearing && fpv.active && !fpv.seated && fpv.playOwner;
        if (p && inTheWay(p)) {
          if (reopen) { reopen = false; openWindow(task); }
          return;
        }
        clearing = false; chairStep(dt);
      }
      else if(reopen){reopen=false;openWindow(task);}
      return;
    }
    if (blocked) { cancel(); return; }
    if (fpv.active !== walkingView || (walkingView && fpv.playBlocked)) { cancel(); return; }
    // Asked to pick a dog up from here: his hands are hers now.
    if (walkingView && (fpv.playGesture?.carrying || fpv.playGesture?.turningToPickup)) { cancel(); return; }
    const current=walkingView && fpv.playOwner;
    if(current && lastPlaced && Math.hypot(current.x-lastPlaced.x,current.y-lastPlaced.y)>1) { cancel(); return; }
    // The dogs first step out of his way; he does not wait for ever.
    if (seq.phase === 'walk' && together && !beside.ready() && (actor.waited = (actor.waited || 0) + dt) < 12) { task?.progress('等狗狗過來'); return; }
    if (seq.phase === 'walk') {
      const before = actor.path.length;
      actor.walking = advanceOwner(actor.position, actor.path, dt, null) > 0;
      if (actor.path.length < before) actor.trail.push({x: actor.position.x, y: actor.position.y});
      if (!actor.path.length) { actor.walking = false; seq.arrived(); }
    } else if (seq.phase === 'leave') {
      if (!actor.leaving) {
        // Retrace from where the owner is: the whole way back if arrived, else the walked trail.
        actor.leaving = actor.path.length ? actor.trail.slice().reverse() : actor.back.slice(1);
      }
      actor.walking = advanceOwner(actor.position, actor.leaving, dt, null) > 0;
      if (!actor.leaving.length) { actor.walking = false; seq.arrived(); }
    }

    chairStep(dt);
    const s = seq.tick(dt);
    if(task?.state==='running'){
      if(s.phase==='look'||(s.phase==='idle'&&!reopen))task.done();
      else task.progress(s.phase==='walk'&&actor.path.length?'走向窗邊 '+distance(actor.position,actor.path.at(-1)):seq.closing?'關窗返回中':'拉開窗簾與窗扇');
    }
    if (s.phase !== 'walk' && s.phase !== 'idle' && s.phase !== 'leave') {
      const p = planOf(s.along, s.inset);
      actor.position.x = p.x; actor.position.y = p.y;
      actor.position.yaw = g.yawIn; // turn to face out
      ownerYaw = actor.position.yaw;
    }
    if (walkingView) {
      fpv.syncOwner(actor.position, actor.back); lastPlaced={...actor.position};
    }
    built.setSash(s.sash * Math.sign(g.moving?.slide || -1));
    curtainSet(s.curtain);
    if (s.phase === 'look' && !seatsSent && !together) sendDogs();
    if (seatsSent) holdDogs();
    if (s.phase === 'idle') { fpv.endOwnerSync?.(); composed=false; inShot=false; chairVisibility(false); releaseDogs(); beside.end(); actor = null; fpv.setPlayActor(null); sync(); return; }
    // Hand targets: the pull on the moving sash, then both palms on the sill either side of the body.
    if (built.pull) built.pull.getWorldPosition(handle);
    const leanAlong = s.along;
    world(leanAlong - 22, g.halfT - 3, g.sillTop + 1, sillL);
    world(leanAlong + 22, g.halfT - 3, g.sillTop + 1, sillR);
    pullReach.weight = s.hand; pullReach.grip = s.grip;
    reachL.weight = reachR.weight = s.rest;
    gesture.reaches.length = 0;
    if (s.hand > 0) gesture.reaches.push(pullReach);
    if (s.rest > 0) gesture.reaches.push(reachL, reachR);
    gesture.lean = together ? s.lean * .2 : s.lean;
    if (together) { if(s.phase==='look'&&!dogsStarted){beside.begin({newYearGather});dogsStarted=true;} if (seq.closing) beside.end(); else if(dogsStarted) beside.update(dt, s, gesture, actor.position, {standOnly}); }
    else gesture.bend = 0;
    fpv.setPlayActor({position: actor.position, walking: actor.walking, gesture, ownShot: inShot});
    if (s.eye && eyeWanted && !together) enterEye(); else if (eyeOn) leaveEye();
    sync();
  }
  function render() {
    // The walk camera updates earlier in the frame. Keep the walk HUD and owner
    // position while showing the composed third-person picture until steered.
    // While he walks there or away the walk camera goes with him.
    const shot = composed && together && seq.busy && !eyeOn && !['walk','leave'].includes(seq.phase);
    inShot = shot;
    chairVisibility(shot);
    if (shot) {
      const c=TOGETHER,p=planOf(c.along,c.inset),q=planOf(c.target.along,c.target.inset);
      camera.position.set(p.x-cx,c.height,p.y-cy);
      camera.lookAt(q.x-cx,c.target.height,q.y-cy);
    }
    if (!eyeOn) { if (headHidden) { headHidden.scale.setScalar(1); headHidden = null; } return; }
    // Seen from inside the head: fold the head (face and hair) away while the camera is there.
    const head = findHead();
    if (head) { head.scale.setScalar(.001); head.updateMatrixWorld(true); headHidden = head; }
    // Keep the camera at the eyes and the look direction the user dragged to.
    dir.copy(controls.target).sub(camera.position);
    if (dir.lengthSq() < 1e-6) dir.set(0, -.6, -.8);
    dir.normalize();
    if (placeEye()) controls.target.copy(camera.position).add(dir);
  }
  return {tick, render, start, close, cancel, built, beside, get together() { return together && seq.busy; },
    get eyeView() { return eyeWanted; }, set eyeView(on) { eyeWanted = !!on; }, get busy() { return seq.busy; }, get phase() { return seq.phase; }, sequence: seq};
}
