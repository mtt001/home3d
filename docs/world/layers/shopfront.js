import {CORE} from '../../building_core.js';
import {makeKit,buildMeshes,detailGroup,disposeGroup} from './detail_kit.js';

// 1F street frontage on the 20M road (south) from the 1F plan (1/100). Plan
// centimetres, X east, Z south, Y up (CORE.entrance.grade = GL+0).
// Bay widths are the printed dimensions along the south edge: 668 / 623 / 680 /
// 565, total 2536. Shops D, C, B, A run west to east and are 一般零售業 (甲組).
// The existing storefronts.js already carries the glazing, doors, roller boxes
// and interiors; this layer adds mullions, blank signboards, door hardware,
// counter silhouettes, the 陽台 (+30) and 前院 (+15) paving and the column
// plinths. Everything marked 推估 is estimated from the drawing, not printed.
// No shop names, street numbers or addresses are carried here.
export const SHOPFRONT = Object.freeze({
  grade: CORE.entrance.grade,
  // Plan levels: +45 shop floor, +30 陽台, +15 前院, GL+0 road.
  levels: Object.freeze({floor: 45, balcony: 30, yard: 15}),
  // Printed widths, west to east. Door share and sign tint are 推估.
  shops: Object.freeze([
    {id: 'D', width: 668, door: 150, doorAt: .68, sign: 0x6f8a86},
    {id: 'C', width: 623, door: 142, doorAt: .68, sign: 0x8a7f6a},
    {id: 'B', width: 680, door: 142, doorAt: .68, sign: 0x72808f},
    {id: 'A', width: 565, door: 150, doorAt: .68, sign: 0x8b6f68}
  ]),
  total: 2536,
  // Existing facade (storefronts.js): glass plane 1737-1743, pilasters to 1756.
  glassFront: 1743,
  glassTop: -775, glassBottom: -1013,
  // 陽台 strip then 前院, measured outward from the pilaster faces (推估 depths).
  balcony: {z0: 1744, z1: 1796},
  yard: {z0: 1796, z1: 1960},
  mullion: {w: 4, pitch: 95, d: 4},
  sign: {y0: -706, y1: -626, z0: 1776, z1: 1782, inset: 14, label: '店面'},
  counter: {z0: 1548, z1: 1584, h: 84, share: .4, edge: 30},
  floorMat: {z0: 1545, z1: 1735, edge: 26, lift: 4.5}
});

const palette = {
  frame: {color: 0x3d4548}, handle: {color: 0xb9bec0},
  floor: {color: 0x2c2f31}, counter: {color: 0x1f2224}, shelf: {color: 0x34383a},
  balcony: {color: 0xb8b1a4}, yard: {color: 0xa59f94}, joint: {color: 0x7b766d},
  stone: {color: 0x8e857a}, sign: {color: 0xffffff}, trim: {color: 0x4a5152}
};

// Edges between shops: x positions 0 / 668 / 1291 / 1971 / 2536.
export function bayEdges(S = SHOPFRONT) {
  const edges = [0];
  for (const s of S.shops) edges.push(edges[edges.length - 1] + s.width);
  return edges;
}

export function shopfrontLayout(S = SHOPFRONT) {
  const kit = makeKit(), edges = bayEdges(S), g = S.grade;
  const bays = S.shops.map((s, i) => {
    const a = edges[i], b = edges[i + 1], doorX = a + s.width * s.doorAt;
    return {id: s.id, a, b, doorX, d0: doorX - s.door / 2, d1: doorX + s.door / 2, sign: s.sign};
  });
  const {glassFront: gz, glassTop: gt, glassBottom: gb} = S, M = S.mullion;
  const signs = [];
  for (const B of bays) {
    // Storefront frame: stall riser, head and transom, side jambs.
    kit.box('frame', B.a + 8, B.b - 8, gb, gb + 28, gz, gz + M.d);
    kit.box('frame', B.a + 8, B.b - 8, gt - 5, gt, gz, gz + M.d + 1);
    kit.box('frame', B.a + 8, B.b - 8, gt - 62, gt - 58, gz, gz + M.d);
    kit.box('frame', B.a + 8, B.a + 8 + M.w + 2, gb, gt, gz, gz + M.d);
    kit.box('frame', B.b - 8 - M.w - 2, B.b - 8, gb, gt, gz, gz + M.d);
    // Mullions at an even pitch either side of the entrance door.
    for (const [x0, x1] of [[B.a + 8, B.d0], [B.d1, B.b - 8]]) {
      const n = Math.max(1, Math.round((x1 - x0) / M.pitch));
      for (let k = 1; k < n; k++) {
        const x = x0 + (x1 - x0) * k / n;
        kit.box('frame', x - M.w / 2, x + M.w / 2, gb + 28, gt - 5, gz, gz + M.d);
      }
    }
    // Entrance door: jambs, mid stile, push bars and a kick plate (door glass exists).
    kit.box('frame', B.d0 - 5, B.d0 + 1, gb, gt - 62, gz + 6, gz + 16);
    kit.box('frame', B.d1 - 1, B.d1 + 5, gb, gt - 62, gz + 6, gz + 16);
    kit.box('frame', B.doorX - 2, B.doorX + 2, gb, gt - 62, gz + 8, gz + 14);
    kit.box('frame', B.d0, B.d1, gb, gb + 28, gz + 8, gz + 14);
    for (const dx of [-9, 9]) kit.box('handle', B.doorX + dx - 1.5, B.doorX + dx + 1.5, gb + 92, gb + 142, gz + 12, gz + 16);
    // Rolling-shutter guide rails at the opening edges (the roller boxes exist).
    for (const x of [B.a + 12, B.b - 12 - 5]) kit.box('trim', x, x + 5, gt, gt + 40, gz + 3, gz + 7);
    // Blank signboard with trim; the label is a shared canvas quad.
    const sg = S.sign, x0 = B.a + sg.inset, x1 = B.b - sg.inset;
    kit.box('sign', x0, x1, sg.y0, sg.y1, sg.z0, sg.z1, B.sign);
    kit.box('trim', x0 - 2, x1 + 2, sg.y0 - 4, sg.y0, sg.z0 - 1, sg.z1 + 2);
    kit.box('trim', x0 - 2, x1 + 2, sg.y1, sg.y1 + 4, sg.z0 - 1, sg.z1 + 2);
    signs.push({id: B.id, x0, x1, y0: sg.y0, y1: sg.y1, z: sg.z1 + .4, tint: B.sign});
    // Interior hint: dark floor mat and a counter + back shelf silhouette.
    const f = S.floorMat, w = B.b - B.a;
    kit.box('floor', B.a + f.edge, B.b - f.edge, S.grade + S.levels.floor + f.lift - 1.5,
      S.grade + S.levels.floor + f.lift, f.z0, f.z1);
    const c = S.counter, cx0 = B.a + c.edge, cx1 = cx0 + Math.round(w * c.share), top = S.grade + S.levels.floor + c.h;
    kit.box('counter', cx0, cx1, S.grade + S.levels.floor + 2, top, c.z0, c.z1);
    kit.box('shelf', cx0, cx1, top + 6, top + 8, c.z0, c.z0 + 14);
    kit.box('shelf', cx0 + 20, cx1 - 20, S.grade + S.levels.floor + 120, S.grade + S.levels.floor + 124, 1520, 1534);
  }
  // Column rhythm: stone plinth footings at the drawn bay partitions.
  const columns = edges.map(x => ({x}));
  for (const x of edges) {
    kit.box('stone', x - 27, x + 27, S.grade + S.levels.balcony, S.grade + S.levels.balcony + 24, 1738, 1762);
    kit.box('trim', x - 6, x + 6, S.sign.y0 - 4, S.sign.y1 + 4, S.sign.z0 - 1, S.sign.z1 + 2);
  }
  // 陽台 strip (+30) and 前院 (+15) paving with joints at a 60 cm module.
  const {balcony: bc, yard: yd} = S, bTop = g + S.levels.balcony, yTop = g + S.levels.yard;
  kit.box('balcony', 0, S.total, g, bTop, bc.z0, bc.z1);
  kit.box('yard', 0, S.total, g, yTop, yd.z0, yd.z1);
  kit.box('stone', 0, S.total, yTop, bTop, bc.z1 - 6, bc.z1);
  for (let x = 60; x < S.total; x += 60) {
    kit.box('joint', x - .6, x + .6, bTop, bTop + .4, bc.z0, bc.z1 - 6);
    kit.box('joint', x - .6, x + .6, yTop, yTop + .4, yd.z0, yd.z1);
  }
  for (let z = yd.z0 + 60; z < yd.z1; z += 60) kit.box('joint', 0, S.total, yTop, yTop + .4, z - .6, z + .6);
  return {items: kit.items, blobs: kit.blobs, signs, bays, columns};
}

// One merged quad geometry for all four sign labels (one draw call).
function signMesh(T, signs) {
  const pos = [], uv = [], col = [], idx = [], c = new T.Color();
  signs.forEach((s, i) => {
    pos.push(s.x0, s.y1, s.z, s.x0, s.y0, s.z, s.x1, s.y0, s.z, s.x1, s.y1, s.z);
    uv.push(0, 1, 0, 0, 1, 0, 1, 1);
    c.setHex(s.tint);
    for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(signs.flatMap(() => [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  let map = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 64);
    g.fillStyle = '#e9e9e9'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(SHOPFRONT.sign.label, 256, 34);
    map = new T.CanvasTexture(cv);
    if ('colorSpace' in map && T.SRGBColorSpace) map.colorSpace = T.SRGBColorSpace;
  }
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({color: 0xffffff, vertexColors: true, ...(map ? {map} : {})}));
  mesh.name = 'shopfront sign labels';
  return mesh;
}

export function shopfrontLayer() {
  return {
    id: 'home-shopfront', minDist: 0, maxDist: 350,
    region: ({transform: t}) => {
      const a = t.planToWorld(-60, 1500), b = t.planToWorld(2600, 2000);
      return [{key: 'shopfront', bounds: [a[0], a[1], b[0], b[1]]}];
    },
    build({THREE: T, transform: t}) {
      const group = detailGroup(T, t), layout = shopfrontLayout();
      buildMeshes(T, group, layout, palette);
      group.add(signMesh(T, layout.signs));
      group.name = 'shopfront';
      return group;
    },
    dispose: disposeGroup
  };
}
