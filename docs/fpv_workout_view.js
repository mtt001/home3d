// Where the workout camera should stand so that furniture does not hide him or
// fill the lens (owner 12/22). Chosen once per move from cached furniture boxes
// (scene cm: x, height, z); no mesh raycasts, nothing per frame.
import * as Exercises from './avatar_exercise.js';

// Head, hands, hips and feet over one whole move, as {f forward, s his left, u up}.
const cache = new Map();
export function envelope(id) {
  if (cache.has(id)) return cache.get(id);
  const {FITNESS=[], WARMUP=[], STRETCH=[], MOBILITY=[], BADUANJIN=[], DYNAMIC=[], TAICHI=[], YOGA=[], movePose, makePose, moveLength} = Exercises;
  const move = [...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC,...TAICHI,...YOGA].find(m => m.id === id) || (id==='easeMarch'?{id,reps:450,repTime:2/3}:{id,seconds:4});
  const length = moveLength?.(move), span = Number.isFinite(length) ? length : 2;
  const points = [];
  let floor = 0;
  for (let i = 0; i < 12 && movePose; i++) {
    const p = movePose(makePose(), move, span * (i + .5) / 12);
    if (p.hands.some(h => h.floor > 0)) floor = Math.max(floor, Math.min(1, Math.max(0, (p.pf + 11) / 82)));
    points.push({f:p.pf, s:0, u:p.pu}, {f:p.pf + 92*Math.sin(p.trunk), s:0, u:p.pu + 92*Math.cos(p.trunk)});
    // A raised hand reaches its fingers higher than the palm.
    for (const h of p.hands) points.push({f:h.f, s:h.s, u:Math.max(2, h.u > 150 ? h.u + 9 : h.u)});
    for (const foot of p.feet) points.push({f:foot.f + 17, s:foot.s, u:2}, {f:foot.f - 7, s:foot.s, u:Math.max(2, foot.u)});
  }
  const result = {points, floor};
  cache.set(id, result);
  return result;
}

// Entry distance of the ray o + t*d into a box, or Infinity. No allocations:
// this runs a few hundred thousand times at a move change.
function entry(box, o, x, y, z) {
  const lo = box.min, hi = box.max;
  let near = 0, far = Infinity, a, b;
  if (x) { a = (lo.x-o.x)/x; b = (hi.x-o.x)/x; near = Math.max(near, x>0?a:b); far = x>0?b:a; }
  else if (o.x < lo.x || o.x > hi.x) return Infinity;
  if (y) { a = (lo.y-o.y)/y; b = (hi.y-o.y)/y; near = Math.max(near, y>0?a:b); far = Math.min(far, y>0?b:a); }
  else if (o.y < lo.y || o.y > hi.y) return Infinity;
  if (near > far) return Infinity;
  if (z) { a = (lo.z-o.z)/z; b = (hi.z-o.z)/z; near = Math.max(near, z>0?a:b); far = Math.min(far, z>0?b:a); }
  else if (o.z < lo.z || o.z > hi.z) return Infinity;
  return near > far ? Infinity : near;
}
export {entry as boxEntry};
const away = (box, p) => Math.hypot(Math.max(box.min.x-p.x, 0, p.x-box.max.x),
  Math.max(box.min.y-p.y, 0, p.y-box.max.y), Math.max(box.min.z-p.z, 0, p.z-box.max.z));

const COLS = 16, ROWS = 12;
/** The share of the picture covered by boxes nearer than `limit` cm along the
 * view. `seen(box)` is told about each box that covers part of it. */
export function nearShare({eye, forward:{x:fx,y:fy,z:fz}, tan, aspect, boxes, limit, seen}) {
  const rl = Math.hypot(fx,fz) || 1, rx = -fz/rl, rz = fx/rl;
  const ux = -rz*fy, uy = rz*fx - rx*fz, uz = rx*fy;
  const corner = Math.hypot(1, tan, tan*aspect);
  const close = boxes.filter(box => away(box, eye) < limit*corner);
  let hits = 0;
  for (let row = 0; row < ROWS; row++) {
    const v = (1 - (row+.5)*2/ROWS) * tan;
    for (let col = 0; col < COLS; col++) {
      const h = ((col+.5)*2/COLS - 1) * tan * aspect;
      let x = fx + rx*h + ux*v, y = fy + uy*v, z = fz + rz*h + uz*v;
      const l = Math.hypot(x,y,z); x/=l; y/=l; z/=l;
      const reach = limit / (x*fx + y*fy + z*fz);
      let hit = false;
      for (const box of close) if (entry(box, eye, x, y, z) < reach) { hit = true; if (!seen) break; seen(box); }
      if (hit) hits++;
    }
  }
  return {near:hits / (COLS*ROWS), close};
}

/**
 * Cost of one camera. `body` and `dogs` are world points; `tan` is the tangent of
 * half the vertical field. Lower is better; `near` is the share of the picture
 * covered by furniture closer than him.
 */
export function rateView({eye, target, tan, aspect, boxes, body, dogs = []}) {
  let fx = target.x-eye.x, fy = target.y-eye.y, fz = target.z-eye.z;
  const fl = Math.hypot(fx,fy,fz) || 1; fx/=fl; fy/=fl; fz/=fl;
  const rl = Math.hypot(fx,fz) || 1, rx = -fz/rl, rz = fx/rl;
  const ux = -rz*fy, uy = rz*fx - rx*fz, uz = rx*fy;
  const framed = p => {
    const x = p.x-eye.x, y = p.y-eye.y, z = p.z-eye.z, depth = x*fx + y*fy + z*fz;
    if (depth < 10) return false;
    const across = (x*rx + z*rz) / depth / (tan*aspect), up = (x*ux + y*uy + z*uz) / depth / tan;
    // The action bar covers the bottom tenth of the screen.
    return Math.abs(across) < .92 && up < .9 && up > -.8;
  };
  const hidden = p => {
    const x = p.x-eye.x, y = p.y-eye.y, z = p.z-eye.z, far = Math.hypot(x,y,z);
    const x0 = Math.min(eye.x,p.x), x1 = Math.max(eye.x,p.x), z0 = Math.min(eye.z,p.z), z1 = Math.max(eye.z,p.z);
    for (const box of boxes) if (box.max.x >= x0 && box.min.x <= x1 && box.max.z >= z0 && box.min.z <= z1 &&
      entry(box, eye, x/far, y/far, z/far) < far-6) return true;
    return false;
  };
  let out = 0, covered = 0, middle = {x:0,y:0,z:0};
  for (const p of body) {
    if (!framed(p)) out++; else if (hidden(p)) covered++;
    middle.x += p.x/body.length; middle.y += p.y/body.length; middle.z += p.z/body.length;
  }
  // Depth along the view, so a cabinet at the edge of the frame counts too.
  const limit = (middle.x-eye.x)*fx + (middle.y-eye.y)*fy + (middle.z-eye.z)*fz - 40;
  const {near, close} = nearShare({eye, forward:{x:fx,y:fy,z:fz}, tan, aspect, boxes, limit});
  const n = body.length || 1;
  let cost = 600*(out+covered)/n + (out ? 60 : 0) + (covered ? 30 : 0) +
    1200*Math.max(0, near-.07) + 80*near;
  if (close.some(box => away(box, eye) < 25)) cost += 200;
  for (const dog of dogs) if (!framed(dog) || hidden(dog)) cost += 25;
  return {cost, near, out:out/n, covered:covered/n};
}

// Small changes of the demonstration shot: around him, closer or farther, higher.
export const TURNS = [0, -20, 20, -40, 40, -60, 60];
const REACH = [1, .85, 1.2], RISE = [0, 40, 80];
/** `place(turn, reach, rise)` returns {eye, target}; the cheapest choice wins. */
export function chooseView(place, scene, {turns = TURNS, from} = {}) {
  // Nothing across the room, or too small to fill any of the picture, matters.
  const at = scene.body[0];
  const boxes = scene.boxes.filter(box => away(box, at) < 450 &&
    Math.max(box.max.x-box.min.x, box.max.y-box.min.y, box.max.z-box.min.z) > 12);
  // Points within a hand's width of each other count once.
  const body = [...new Map(scene.body.map(p => [[p.x,p.y,p.z].map(v => Math.round(v/10)).join(), p])).values()];
  scene = {...scene, boxes, body};
  let best = null;
  for (const degrees of turns) for (const reach of REACH) for (const rise of RISE) {
    const turn = degrees*Math.PI/180;
    // Stay with the last choice unless another is clearly better.
    const extra = .2*Math.abs(degrees) + 40*Math.abs(reach-1) + .15*rise +
      (from ? 12*Math.abs(turn-from.turn) + 15*Math.abs(reach-from.reach) + .05*Math.abs(rise-from.rise) : 0);
    if (best && extra >= best.cost) continue;
    const rating=rateView({...scene, ...place(turn, reach, rise)});
    // A visible hand or foot behind a cabinet is less useful than a
    // slightly wider shot. Prefer an unobstructed line to the body.
    const cost = extra + rating.cost + 1200*rating.covered;
    if (!best || cost < best.cost) best = {turn, reach, rise, cost};
  }
  return best;
}
