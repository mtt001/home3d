import {CORE} from '../../building_core.js';
import {FINISH} from '../../building_core_finish.js';
import {makeKit,headingYaw,buildMeshes,detailGroup,disposeGroup,distanceToPolygon,distanceToSegment} from './detail_kit.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';
import {GUARDHOUSE} from './guardhouse.js';

// Plan centimetres, X east, Z south. Layout follows the owner's photos from the 4F living-room
// window (2026-12-17): a cream mosaic plaza in an S-shaped band from the vehicle gate to the lobby
// porch, with grey-framed diamond-check panels; lush beds on both sides, black rocks and red
// cordyline; a curving stepping-stone path through the north-east garden and square stepping
// stones in the lawn under the window. Positions are estimates (推估) read off the photos.
export const COURT = Object.freeze({
  grade: CORE.entrance.grade,
  // Walking line from the foot of the lobby steps to the gate; it mirrors the `court` waypoints
  // in journey.js (a test compares the two). journey_core_route.js swaps the gate end for GATE_APPROACH.
  route: Object.freeze([[1080,-490],[450,-850],[190,-1280],[100,-1190],[-94,-1115]]),
  // Slabs already placed by the building core.
  slabs: Object.freeze([[1000,1200,-1115,-490],[-94,1100,-1210,-1020],[235,450,-950,-760]]),
  // The existing courtyard floor tops out about 6 cm above the slab grade (measured in the browser).
  floorTop: 6,
  // S-shaped mosaic plaza (closed polygon): gate edge, south curve to the porch, north curve back.
  plaza: Object.freeze([
    [-94,-1360],[-94,-960],[230,-960],[320,-880],[420,-765],[560,-655],[720,-592],[880,-560],[1000,-520],[1012,-490],
    [1205,-490],[1320,-522],[1415,-600],[1450,-660],
    [1340,-728],[1255,-858],[1080,-928],[905,-988],[765,-1058],[655,-1158],[565,-1278],[470,-1348],[330,-1372]]),
  mosaicRepeat: 80,          // cm per texture repeat (16 tiles of 5 cm)
  panelRepeat: 40,
  // Diamond-check panels: centre [x,z], side, grey frame width.
  panels: Object.freeze([[175,-1165,230],[400,-1255,110],[520,-1065,150],[800,-815,210],[640,-712,120]]),
  panelFrame: 11,
  edging: {width: 16, high: 9},   // dark pebble strip along the curved bed edges (flush, stepped over)
  // Ground-cover beds (closed polygons) around the plaza.
  beds: Object.freeze([
    // South-west bed and the lawn under the window, from the gate pillar to the porch.
    Object.freeze([[-80,-945],[230,-945],[320,-865],[420,-750],[560,-640],[720,-577],[880,-545],[1000,-505],[1008,-360],[-80,-360]]),
    // North-east garden up to the cross street, wrapping behind the guard house.
    Object.freeze([[345,-1387],[480,-1363],[580,-1288],[670,-1170],[778,-1073],[915,-1003],[1088,-943],[1265,-873],
      [1330,-815],[1330,-1340],[910,-1340],[910,-2050],[0,-2050],[0,-1632],[345,-1632]])
  ]),
  // Curving stepping-stone path (north-east garden) and the lawn stones under the window.
  path: Object.freeze([[545,-1300],[592,-1430],[572,-1560],[612,-1690],[566,-1830],[528,-1960],[508,-2035]]),
  pathStone: {len: 56, wid: 28, pitch: 42, high: 4},
  lawnStones: {x: Object.freeze([735,835]), z0: -395, z1: -555, pitch: 52, size: 40},
  // Trees already standing in the site (trees.js) keep their trunks clear.
  trees: Object.freeze([[155,-2390],[405,-2110],[700,-1815]]),
  // Low granite wall on the east boundary (pink neighbour beyond).
  eastWall: {x: 1330, z0: -830, z1: -2050, thick: 18, high: 115},
  // Black garden rocks set among the shrubs (photos).
  rocks: Object.freeze([[820,-1250],[960,-1180],[1110,-1110],[880,-1420],[1050,-1350],[760,-1520],[1190,-1250],[300,-640],[170,-520],[980,-1600]]),
  bollards: Object.freeze([[330,-700],[930,-470],[700,-1120],[1180,-960]]),
  bollard: {high: 56, size: 8},
  // The street boundary in plan z (gate opening between -913 and -1619 stays clear); see gate_fence.js.
  boundaryRuns: Object.freeze([[-540, -905], [-1635, -2175]]),
  seed: 1217
});

const P = FINISH.palette.courtyard;
const palette = {
  panelEdge: {color: P.panelEdge}, edging: {color: P.edging}, stone: {color: P.stepStone},
  rock: {color: P.rock}, wall: {color: P.wallStone}, cap: {color: P.wallCap},
  leaf: {color: P.leaf}, cordyline: {color: P.cordyline},
  metal: {color: P.metal}, lamp: {color: P.lamp, emissive: P.lampEmissive, emissiveIntensity: 1.1}
};

function inside(p, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}
const polyDist = (p, poly) => distanceToPolygon(p, poly);
function lineDist(p, line) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, distanceToSegment(p, line[i - 1], line[i]));
  return d;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// Planting positions are only kept where nothing walks or stands.
export function plantingClear(p, r = 0) {
  // Keep the cut-out in site.js open, including the crowns of edge shrubs.
  if(p[1]<-1340+Math.max(42,r)&&p[0]>910-Math.max(42,r))return false;
  const C = COURT, G = GUARDHOUSE;
  if (polyDist(p, C.plaza) < 34 + r || inside(p, C.plaza)) return false;
  if (lineDist(p, C.path) < 44 + r) return false;
  if (p[0] > G.x0 - 40 - r && p[0] < G.x1 + 40 + r && p[1] > G.z0 - 40 - r && p[1] < G.z1 + 150 + r) return false;
  if (C.trees.some(t => Math.hypot(p[0] - t[0], p[1] - t[1]) < 70 + r)) return false;
  if (p[0] > 0 - r && p[0] < 230 + r && p[1] > -960 - r && p[1] < -750 + r) return false;     // guard room
  const L = C.lawnStones;
  if (p[0] > L.x[0] - 60 && p[0] < L.x[1] + 60 && p[1] < L.z0 + 50 && p[1] > L.z1 - 60) return false;
  if (p[0] > C.eastWall.x - 30 - r) return false;
  return true;
}

function edgeStrip(kit, a, b, y) {
  const {width, high} = COURT.edging, d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d);
  if (L < 2) return;
  kit.rbox('edging', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, y, y + high, L + 4, width, headingYaw(d[0] / L, d[1] / L));
}

export function courtyardLayout() {
  const kit = makeKit(), C = COURT, y = C.grade, rand = rng(C.seed);
  // Grey frames of the diamond panels (the mosaic and the panel faces are textured planes).
  const top = y + C.floorTop;
  for (const [x, z, s] of C.panels) {
    const h = s / 2, f = C.panelFrame;
    kit.box('panelEdge', x - h, x + h, top + .6, top + 1.4, z - h, z - h + f);
    kit.box('panelEdge', x - h, x + h, top + .6, top + 1.4, z + h - f, z + h);
    kit.box('panelEdge', x - h, x - h + f, top + .6, top + 1.4, z - h + f, z + h - f);
    kit.box('panelEdge', x + h - f, x + h, top + .6, top + 1.4, z - h + f, z + h - f);
  }
  // Dark pebble edging along both curved plaza edges (not across the gate or the porch).
  const pl = C.plaza, south = pl.slice(1, 10), north = pl.slice(13).concat([pl[0]]);
  for (const run of [south, pl.slice(10, 14), north]) for (let i = 1; i < run.length; i++) edgeStrip(kit, run[i - 1], run[i], y);
  // Stepping stones: rectangles across the curving path, squares in the lawn.
  const S = C.pathStone;
  const path = C.path, lengths = [], total = path.slice(1).reduce((sum, b, i) => {
    const a = path[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]); lengths.push(length); return sum + length;
  }, 0);
  for (let distance = S.pitch / 2, index = 0; distance < total; distance += S.pitch, index++) {
    let segment = 0, along = distance;
    while (segment < lengths.length - 1 && along > lengths[segment]) along -= lengths[segment++];
    const a = path[segment], b = path[segment + 1], t = along / lengths[segment];
    const prev = path[Math.max(0, segment - 1)], next = path[Math.min(path.length - 1, segment + 2)];
    const before = [b[0] - prev[0], b[1] - prev[1]], after = [next[0] - a[0], next[1] - a[1]];
    const dx = before[0] * (1 - t) + after[0] * t, dz = before[1] * (1 - t) + after[1] * t;
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    const tone = [0xbab3a4, 0xc0b8a8, 0xb5ad9e, 0xc3bbab][index % 4];
    kit.rbox('stone', x, z, y + 1, y + C.floorTop + S.high, S.wid, S.len, headingYaw(dx, dz), tone);
  }
  const W = C.lawnStones;
  for (const x of W.x) for (let z = W.z0; z >= W.z1; z -= W.pitch)
    kit.box('stone', x - W.size / 2, x + W.size / 2, y + 1, y + C.floorTop + 3, z - W.size / 2, z + W.size / 2, 0xaaa597);
  // East boundary wall with a lighter coping.
  const E = C.eastWall;
  kit.box('wall', E.x, E.x + E.thick, y, y + E.high, E.z1, E.z0);
  kit.box('cap', E.x - 2, E.x + E.thick + 2, y + E.high, y + E.high + 5, E.z1, E.z0);

  // Planting: trimmed hedges hugging the plaza edges, mixed shrubs, ferns, black rocks, red cordyline.
  const greens = [P.shrubTall, P.shrubLow, P.leaf, P.shrubLight, 0x3f6d3c, 0x5c8a4c];
  const hedge = (run, off, side) => {
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d), n = [-d[1] / L * side, d[0] / L * side];
      for (let t = 25; t < L - 10; t += 48) {
        const p = [a[0] + d[0] * t / L + n[0] * off, a[1] + d[1] * t / L + n[1] * off];
        if (!plantingClear(p, -10)) continue;
        kit.blob('leaf', p[0], y + 24, p[1], 30, 24, 30, greens[(i + Math.round(t)) % 3]);
      }
    }
  };
  hedge(north, 60, -1); hedge(south, 60, 1);
  for (const bed of C.beds) {
    const xs = bed.map(p => p[0]), zs = bed.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const want = Math.round((x1 - x0) * (z1 - z0) / 26000);
    for (let k = 0, made = 0; k < want * 6 && made < want; k++) {
      const p = [x0 + rand() * (x1 - x0), z0 + rand() * (z1 - z0)], r = rand();
      if (!inside(p, bed) || !plantingClear(p, 20)) continue;
      made++;
      if (r < .62) {               // rounded shrub, sometimes doubled
        const s = 22 + rand() * 30, c = greens[Math.floor(rand() * greens.length)];
        kit.blob('leaf', p[0], y + s * .8, p[1], s * 1.15, s * .9, s, c);
        if (rand() < .4) kit.blob('leaf', p[0] + s * .7, y + s * .55, p[1] - s * .4, s * .7, s * .6, s * .7, greens[(made + 2) % greens.length]);
      } else if (r < .72) {        // black rock
        const s = 14 + rand() * 14;
        kit.blob('rock', p[0], y + s * .5, p[1], s * 1.2, s * .8, s, rand() < .5 ? P.rock : 0x46443f);
      } else if (r < .9) {         // red cordyline clump
        for (let j = 0; j < 4; j++) {
          const a = j * Math.PI / 2 + rand() * .6;
          kit.blob('cordyline', p[0] + Math.cos(a) * 9, y + 46, p[1] + Math.sin(a) * 9, 6, 34, 6, [P.cordyline, 0xa8304f, 0x6f1d3a, 0x8e2443][j]);
        }
        kit.blob('leaf', p[0], y + 12, p[1], 16, 12, 16, P.shrubLow);
      } else {                     // low fern / ground shrub
        kit.blob('leaf', p[0], y + 10, p[1], 32, 11, 26, P.shrubLight);
      }
    }
  }
  for (const [x, z] of C.rocks) if (plantingClear([x, z], 10)) {
    const r = 16 + (x * 7 + z * 3 & 15);
    kit.blob('rock', x, y + r * .45, z, r * 1.4, r * .75, r, (x + z) % 2 ? P.rock : 0x46443f);
    kit.blob('rock', x + r * 1.2, y + r * .3, z + r * .5, r * .7, r * .45, r * .6, 0x3b3a37);
  }
  // A row of red cordyline along the street fence behind the guard house, as in the photos.
  for (let x = 40; x < 1440; x += 85) {
    const p = [x, -2020];
    if (!plantingClear(p, 0)) continue;
    for (let j = 0; j < 3; j++) kit.blob('cordyline', x + (j - 1) * 10, y + 52, -2020 + (j % 2) * 8, 6, 40, 6, [P.cordyline, 0xa8304f, 0x8e2443][j]);
  }

  // Inside the street boundary (the planter wall and arch railing of gate_fence.js, plan x ~ 0): a clipped hedge with red ti
  // plants (cordyline) between the trees, in the two wall runs only; nothing is placed in the gate opening.
  for (const [za, zb] of COURT.boundaryRuns) for (let z = za, i = 0; z > zb; z -= 58, i++) {
    const p = [52, z];
    if (!plantingClear(p, 0)) continue;
    kit.blob('leaf', p[0], y + 26, p[1], 24, 26, 34, greens[i % 3]);
    if (i % 2 === 0 && plantingClear([p[0] + 6, z - 29], 0)) for (let j = 0; j < 4; j++) {
      const a = j * Math.PI / 2 + i;
      kit.blob('cordyline', p[0] + 18 + Math.cos(a) * 7, y + 50, z - 29 + Math.sin(a) * 7, 6, 36, 6, [P.cordyline, 0xa8304f, 0x6f1d3a, 0x8e2443][j]);
    }
  }

  // Low garden lights at the bed edges, and warm wall lamps on the lobby front wall.
  const B = COURT.bollard;
  for (const [x, z] of C.bollards) {
    kit.rbox('metal', x, z, y, y + B.high, B.size, B.size, 0);
    kit.rbox('lamp', x, z, y + B.high, y + B.high + 7, B.size + 4, B.size + 4, 0);
    kit.rbox('metal', x, z, y + B.high + 7, y + B.high + 9, B.size + 7, B.size + 7, 0);
  }
  for (const x of [1000, 1215]) {
    kit.box('metal', x - 9, x + 9, CORE.floorHeights[0] + 205, CORE.floorHeights[0] + 225, -343, -340);
    kit.box('lamp', x - 7, x + 7, CORE.floorHeights[0] + 207, CORE.floorHeights[0] + 223, -347, -343);
  }
  return {items: kit.items, blobs: kit.blobs, route: C.route, posts: []};
}

// Flat textured surfaces: [{name, tris:[[x,z]...], uvScale}] in plan cm (pure data for tests).
export function courtyardSurfaces() {
  const C = COURT, panels = [];
  for (const [x, z, s] of C.panels) {
    const h = s / 2 - C.panelFrame;
    panels.push([x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z - h], [x + h, z + h], [x - h, z + h]);
  }
  return {plaza: C.plaza, beds: C.beds, panels};
}

// Procedural tile textures (no photos). Null without a DOM (tests), then plain colours are used.
function tileTexture(T, kind) {
  if (typeof document === 'undefined') return null;
  const n = kind === 'mosaic' ? 16 : 8, px = 16, c = document.createElement('canvas');
  c.width = c.height = n * px;
  const g = c.getContext('2d'), rand = rng(kind === 'mosaic' ? 5 : 9);
  g.fillStyle = kind === 'mosaic' ? '#d6cdb9' : '#c9c2b6'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let col;
    if (kind === 'mosaic') col = ['#efe7d5', '#ebe2cf', '#f3ecdc', '#e6dcc8'][Math.floor(rand() * 4)];
    else col = (i + j) % 2 ? '#a4a3aa' : ((i - j + 8) % 4 === 0 ? '#d6abab' : '#f1ebde');
    g.fillStyle = col; g.fillRect(i * px + 1, j * px + 1, px - 2, px - 2);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  if ('colorSpace' in t && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function surfaceMesh(T, name, positions, uvs, color, map) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setAttribute('normal', new T.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const m = new T.Mesh(g, new T.MeshLambertMaterial({color: map ? 0xffffff : color, map: map ?? null, side: T.DoubleSide}));
  m.name = name; m.receiveShadow = true;
  return m;
}
function polygonTriangles(T, poly) {
  const tri = T.ShapeUtils.triangulateShape(poly.map(([x, z]) => new T.Vector2(x, z)), []);
  return tri.flatMap(([a, b, c]) => [poly[a], poly[c], poly[b]]);
}
function flat(points, y, repeat) {
  const pos = [], uv = [];
  for (const [x, z] of points) { pos.push(x, y, z); uv.push(x / repeat, -z / repeat); }
  return [pos, uv];
}

export function courtyardLayer() {
  return {
    id: 'home-courtyard', minDist: 0, maxDist: 60,
    region: ({transform: t}) => {
      const a = t.planToWorld(-150, -2100), b = t.planToWorld(1520, -330);
      return [{key: 'courtyard', bounds: [a[0], a[1], b[0], b[1]]}];
    },
    build(context) {
      const {THREE: T, transform: t} = context;
      const group = detailGroup(T, t), layout = courtyardLayout(), C = COURT, y = C.grade + C.floorTop;
      const s = courtyardSurfaces();
      const mosaic = tileTexture(T, 'mosaic'), check = tileTexture(T, 'check');
      const add = (name, pts, yy, rep, color, map) => { const [p, u] = flat(pts, yy, rep); group.add(surfaceMesh(T, name, p, u, color, map)); };
      add('courtyard plaza', polygonTriangles(T, s.plaza), y + .5, C.mosaicRepeat, P.mosaic, mosaic);
      add('courtyard panels', s.panels, y + .8, C.panelRepeat, P.check, check);
      add('courtyard beds', s.beds.flatMap(b => polygonTriangles(T, b)), C.grade + 4.5, 100, P.groundcover, null);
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
