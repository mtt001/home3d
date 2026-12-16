import {CORE} from '../../building_core.js';
import {FINISH} from '../../building_core_finish.js';
import {makeKit,headingYaw,buildMeshes,detailGroup,disposeGroup} from './detail_kit.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// Plan centimetres. Everything here is an estimate (推估): the plan sheets give no
// courtyard fittings. Dimensions live in this one table.
export const COURT = Object.freeze({
  grade: CORE.entrance.grade,
  // Walking line from the foot of the lobby steps to the gate; it mirrors the
  // `court` waypoints in journey.js (a test compares the two).
  route: Object.freeze([[1080,-490],[450,-850],[190,-1280],[100,-1190],[-94,-1115]]),
  // Slabs already placed by the building core; pavers lie on top of them.
  slabs: Object.freeze([[1000,1200,-1115,-490],[-94,1100,-1210,-1020],[235,450,-950,-760]]),
  // The existing courtyard floor tops out about 6 cm above the slab grade (measured
  // in the browser: pavers lower than that z-fight or vanish). Paving is laid on it.
  floorTop: 6,
  paver: {size: 40, joint: 2, thick: 0.9, ribbonCols: 4, ribbonThick: 1.5},
  awning: {halfSpan: 150, post: 9, postEvery: 240, roofY: 262, roofThick: 4,
    beam: 4, overhang: 25, endOverhang: 10, minPostGap: 85, spacing: 240},
  planter: {len: 150, wid: 50, high: 42, wall: 6},
  bench: {len: 150, wid: 46, seat: 44, back: 82},
  bollard: {every: 240, side: 112, high: 56, size: 8},
  planters: Object.freeze([
    [940,-405,0],[1220,-405,0],
    [1260,-690,Math.PI/2],[1260,-930,Math.PI/2],[1260,-1150,Math.PI/2],
    [330,-640,0],[640,-1100,0],[900,-1140,0]]),
  benches: Object.freeze([[700,-960,0],[880,-1060,0],[330,-720,Math.PI/2]])
});

const P = FINISH.palette.courtyard;
const palette = {
  paverA: {color: P.paverA}, paverB: {color: P.paverB}, paverC: {color: P.paverC}, paverEdge: {color: P.paverEdge},
  stone: {color: P.stone}, soil: {color: P.soil}, leaf: {color: P.leaf},
  wood: {color: P.wood}, metal: {color: P.metal}, lamp: {color: P.lamp, emissive: P.lampEmissive, emissiveIntensity: 1.1},
  roof: {color: P.roof, opacity: 0.32}
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len2 = v => Math.hypot(v[0], v[1]);

function rectPavers(kit, [x0, x1, z0, z1], y) {
  const {size, joint, thick} = COURT.paver;
  for (let x = x0, i = 0; x < x1 - 1; x += size, i++)
    for (let z = z0, j = 0; z < z1 - 1; z += size, j++) {
      const r = Math.min(x + size, x1), s = Math.min(z + size, z1);
      if (r - x < 6 || s - z < 6) continue;
      const edge = x === x0 || z === z0 || x + size >= x1 - 1 || z + size >= z1 - 1;
      kit.box(edge ? 'paverEdge' : (i * 7 + j * 3) % 5 === 0 ? 'paverC' : (i + j) % 2 ? 'paverA' : 'paverB',
        x + joint / 2, r - joint / 2, y + .2, y + thick, z + joint / 2, s - joint / 2);
    }
}

function ribbon(kit, a, b, index, y) {
  const {size, joint, ribbonCols, ribbonThick} = COURT.paver;
  const d = sub(b, a), L = len2(d), u = [d[0] / L, d[1] / L], n = [-u[1], u[0]], yaw = headingYaw(...u);
  const rows = Math.ceil(L / size), top = y + ribbonThick + index * .25;
  for (let k = 0; k < rows; k++) {
    const t = Math.min(L, (k + .5) * size), run = Math.min(size, L - k * size);
    for (let c = 0; c < ribbonCols; c++) {
      const o = (c - (ribbonCols - 1) / 2) * size;
      kit.rbox((k + c) % 2 ? 'paverA' : 'paverB', a[0] + u[0] * t + n[0] * o, a[1] + u[1] * t + n[1] * o,
        top - .7, top, run - joint, size - joint, yaw);
    }
  }
}

function planter(kit, x, z, yaw) {
  const {len, wid, high, wall} = COURT.planter, y = COURT.grade;
  kit.rbox('stone', x, z, y, y + high, len, wid, yaw);
  kit.rbox('soil', x, z, y + high, y + high + 1.5, len - wall, wid - wall, yaw);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  // Mixed planting: a tall dark shrub, a pink flowering one and low ground cover between the round shrubs.
  const at = o => [x + o * Math.cos(yaw), z - o * Math.sin(yaw)];
  const top = y + high + 1.5;
  let q = at(-len * .28); kit.blob('leaf', q[0], top + 36, q[1], 17, 38, 17, P.shrubTall);
  q = at(len * .30); kit.blob('leaf', q[0], top + 22, q[1], 20, 22, 20, P.shrubFlower);
  q = at(len * .02); kit.blob('leaf', q[0], top + 8, q[1], 26, 9, 18, P.shrubLow);
  q = at(-len * .05); kit.blob('leaf', q[0], top + 12, q[1] + 6, 12, 10, 12, P.shrubLight);
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * len / 4.4, r = 24 + (i % 2) * 6;
    kit.blob('leaf', x + o * c, y + high + 14 + r * .55, z - o * s, r * 1.05, r * .8, r * .95,
      [0x4d7a45, 0x5c8a4c, 0x3f6d3c, 0x68914f][i]);
  }
}

function bench(kit, x, z, yaw) {
  const {len, wid, seat, back} = COURT.bench, y = COURT.grade, c = Math.cos(yaw), s = Math.sin(yaw);
  // Local frame: u along the bench length, v towards the sitter (back at -v).
  const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
  for (const v of [-wid / 2 + 8, 0, wid / 2 - 8]) { const [px, pz] = at(0, v);
    kit.rbox('wood', px, pz, y + seat - 5, y + seat, len, 11, yaw); }
  for (const [lo, hi] of [[seat + 20, seat + 31], [seat + 36, seat + 47]]) { const [px, pz] = at(0, -wid / 2 + 2);
    kit.rbox('wood', px, pz, y + lo, y + hi, len, 3, yaw); }
  for (const u of [-len / 2 + 12, len / 2 - 12]) {
    for (const v of [-wid / 2 + 4, wid / 2 - 6]) { const [px, pz] = at(u, v);
      kit.rbox('metal', px, pz, y, y + seat - 5, 5, 5, yaw); }
    const [bx, bz] = at(u, -wid / 2 + 2);
    kit.rbox('metal', bx, bz, y + seat - 5, y + back, 5, 4, yaw);
  }
}

export function courtyardLayout() {
  const kit = makeKit(), y = COURT.grade, {route} = COURT, A = COURT.awning;
  const floor = y + COURT.floorTop;
  for (const r of COURT.slabs) rectPavers(kit, r, floor);
  route.slice(1).forEach((p, i) => ribbon(kit, route[i], p, i, floor));
  for (const [x, z, yaw] of COURT.planters) planter(kit, x, z, yaw);
  for (const [x, z, yaw] of COURT.benches) bench(kit, x, z, yaw);

  // Covered walkway: translucent roof on a metal frame following the route.
  const posts = [];
  route.slice(1).forEach((p, i) => {
    const a = route[i], d = sub(p, a), L = len2(d), u = [d[0] / L, d[1] / L], n = [-u[1], u[0]], yaw = headingYaw(...u);
    const e0 = i === 0 ? A.endOverhang : A.overhang, e1 = i === route.length - 2 ? A.endOverhang : A.overhang;
    const total = L + e0 + e1, mid = (e1 - e0) / 2, top = y + A.roofY + i * 1.2;
    kit.rbox('roof', a[0] + u[0] * (L / 2 + mid), a[1] + u[1] * (L / 2 + mid), top, top + A.roofThick,
      total, A.halfSpan * 2 + 20, yaw);
    for (const side of [-1, 1]) // long gutters
      kit.rbox('metal', a[0] + u[0] * (L / 2 + mid) + n[0] * side * (A.halfSpan + 6),
        a[1] + u[1] * (L / 2 + mid) + n[1] * side * (A.halfSpan + 6), top - A.beam, top, total, 4, yaw);
    for (let t = 0; t <= L + .1; t += A.spacing) { // rafters
      kit.rbox('metal', a[0] + u[0] * t, a[1] + u[1] * t, top - A.beam, top, 4, A.halfSpan * 2 + 12, yaw);
    }
    for (let t = A.postEvery / 2; t < L; t += A.postEvery)
      for (const side of [-1, 1]) posts.push([a[0] + u[0] * t + n[0] * side * A.halfSpan,
        a[1] + u[1] * t + n[1] * side * A.halfSpan, top]);
  });
  const routeDistance = p => Math.min(...route.slice(1).map((q, i) => segmentDistance(p, route[i], q)));
  const kept = posts.filter(p => routeDistance(p) >= A.minPostGap);
  for (const [x, z, top] of kept)
    kit.rbox('metal', x, z, y, top - A.beam, A.post, A.post, 0);

  // Low garden lights along one edge of the walkway.
  const B = COURT.bollard;
  route.slice(1).forEach((p, i) => {
    const a = route[i], d = sub(p, a), L = len2(d), u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];
    for (let t = B.every / 2; t < L - 40; t += B.every) {
      const x = a[0] + u[0] * t - n[0] * B.side, z = a[1] + u[1] * t - n[1] * B.side;
      kit.rbox('metal', x, z, y, y + B.high, B.size, B.size, 0);
      kit.rbox('lamp', x, z, y + B.high, y + B.high + 7, B.size + 4, B.size + 4, 0);
      kit.rbox('metal', x, z, y + B.high + 7, y + B.high + 9, B.size + 7, B.size + 7, 0);
    }
  });
  // Wall lamps on the lobby front wall (warm, no text), facing the courtyard.
  for (const x of [1000, 1215]) {
    kit.box('metal', x - 9, x + 9, CORE.floorHeights[0] + 205, CORE.floorHeights[0] + 225, -343, -340);
    kit.box('lamp', x - 7, x + 7, CORE.floorHeights[0] + 207, CORE.floorHeights[0] + 223, -347, -343);
  }
  return {items: kit.items, blobs: kit.blobs, route, posts: kept};
}

function segmentDistance(p, a, b) {
  const d = sub(b, a), L2 = d[0] * d[0] + d[1] * d[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2));
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t);
}

export function courtyardLayer() {
  return {
    id: 'home-courtyard', minDist: 0, maxDist: 60,
    region: ({transform: t}) => {
      const a = t.planToWorld(-150, -1330), b = t.planToWorld(1520, -330);
      return [{key: 'courtyard', bounds: [a[0], a[1], b[0], b[1]]}];
    },
    build(context) {
      const {THREE: T, transform: t} = context;
      const group = detailGroup(T, t), layout = courtyardLayout();
      const made = buildMeshes(T, group, layout, palette);
      // Evening: lamp heads glow, with a soft pool on the ground (shared sky draws).
      for (const m of made) if (m.name === 'detail lamp') duskEmissive(m, m.material, m.material.emissiveIntensity, 3);
      const lamps = layout.items.filter(i => i.finish === 'lamp' && i.s[0] > 6)
        .map(i => planLamp(t, i.c[0], i.c[1] + i.s[1] / 2, i.c[2], COURT.grade, 1.8));
      group.userData.lamps = lamps;
      group.userData.unregisterLamps = registerLamps(context, lamps);
      return group;
    },
    dispose(group) { group.userData.unregisterLamps?.(); disposeGroup(group); }
  };
}
