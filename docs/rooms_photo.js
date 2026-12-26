// Rooms matched to the owner's photos (bathroom, 和室, bedroom 1, back balcony, living room).
// Shapes and plain colours only. Every piece stays inside the footprint of the record it draws, so
// walking, activities and the furniture editor are unchanged. Each piece is one merged,
// vertex-coloured mesh with a shared material; kitchen_photo.js items are not touched. Units: cm.
import {paddedBox, fan} from './living_finish.js?v=wood1';
import {FLOOR_ITEMS, standing, furnished} from './rooms_floor.js';
import {pantryCabinet, kitchenRack, fridgeFront, toolRail, drainShelf, rumpledQuilt, cornerPile,
  dressingThings, laundryShelf, hallThings, greyTrolley} from './rooms_home.js';

const materials = new WeakMap();      // THREE -> the one shared material
const built = new Map();              // item id -> {key, geo}: reused while the size is the same, else disposed

function shared(T) {
  let m = materials.get(T);
  if (!m) { m = new T.MeshLambertMaterial({vertexColors: true, side: T.DoubleSide}); materials.set(T, m); }
  return m;
}

// A small collector: add shapes with a colour, then merge them into one geometry.
function parts(T) {
  const xyz = [], nrm = [], rgb = [];
  const add = (geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const flat = geo.index ? geo.toNonIndexed() : geo;
    if (flat !== geo) geo.dispose();
    flat.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz)));
    const p = flat.getAttribute('position'), n = flat.getAttribute('normal'), c = new T.Color(color);
    for (let i = 0; i < p.count; i++) {
      xyz.push(p.getX(i), p.getY(i), p.getZ(i));
      nrm.push(n.getX(i), n.getY(i), n.getZ(i));
      rgb.push(c.r, c.g, c.b);
    }
    flat.dispose();
  };
  const coloured = geo => {                       // a mesh that already carries vertex colours
    const flat = geo.index ? geo.toNonIndexed() : geo;
    for (const [list, key] of [[xyz, 'position'], [nrm, 'normal'], [rgb, 'color']]) {
      const a = flat.getAttribute(key);
      for (let i = 0; i < a.count; i++) list.push(a.getX(i), a.getY(i), a.getZ(i));
    }
    if (flat !== geo) flat.dispose();
  };
  const box = (w, h, d, color, x, y, z, rx, ry, rz) => add(new T.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
  const soft = (w, h, d, r, color, x, y, z, ry = 0) => {
    if (Math.max(w, d) <= 34) return box(w, h, d, color, x, y, z, 0, ry);     // too small to show a rounded edge
    const mesh = paddedBox(T, new T.Mesh(new T.BoxGeometry(w, h, d)), r);
    add(mesh.geometry, color, x, y, z, 0, ry, 0);
  };
  const cyl = (top, bottom, h, color, x, y, z, seg = 14, rx, ry, rz) =>
    add(new T.CylinderGeometry(top, bottom, h, seg), color, x, y, z, rx, ry, rz);
  const geometry = () => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return geo;
  };
  return {add, coloured, box, soft, cyl, geometry};
}

// The same collector, but every shape lands in `g` as its own mesh.
function pieceByPiece(T, g) {
  return Object.fromEntries(['add', 'box', 'soft', 'cyl'].map(name => [name, (...args) => {
    const p = parts(T);
    p[name](...args);
    g.add(meshOf(T, p.geometry()));
  }]));
}

function meshOf(T, geo) {
  const mesh = new T.Mesh(geo, shared(T));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/* ---------- furniture ---------- */

function toilet(T, p, {w, d, h}) {
  const white = '#f7f6f1', shade = '#dcdcd6';
  const zb = -d * .14, rx = w * .42, rz = d * .32, k = rz / rx;
  // Pedestal and bowl: one lathe profile, stretched front to back.
  const profile = [[.52, 0], [.56, 5], [.44, 14], [.62, 27], [.95, 37], [1, 41]]
    .map(([r, y]) => new T.Vector2(r * rx, y));
  p.add(new T.LatheGeometry(profile, 24), white, 0, 0, zb, 0, 0, 0, 1, 1, k);
  p.add(new T.TorusGeometry(rx * .84, rx * .16, 8, 24), white, 0, 41.6, zb, Math.PI / 2, 0, 0, 1, k, .5);   // seat ring
  p.add(new T.CircleGeometry(rx * .7, 24), '#b9d3da', 0, 39, zb, -Math.PI / 2, 0, 0, 1, k, 1);              // water
  const td = d * .26, tz = d / 2 - td / 2 - .5, th = h - 43;
  p.soft(w * .6, 40, d * .2, 6, white, 0, 20, d / 2 - d * .2);                  // neck to the wall
  p.soft(w - 2, th, td, 5, white, 0, 40 + th / 2, tz);                          // tank
  p.soft(w, 4, td + 1, 1.8, shade, 0, h - 2, tz);                               // tank lid
  p.cyl(2.6, 2.6, 1.6, '#aeb6ba', 0, h + .4, tz, 14);                           // flush button
  p.add(new T.CylinderGeometry(rx * .9, rx * .9, 2, 24), white, 0, 41 + rz * .55, d / 2 - td - 2.2, Math.PI / 2 - .08, 0, 0, 1, 1, k * .72);  // raised lid
}

// `q` collects the quilt thrown over the foot: a mesh of its own, put away while another quilt is out.
function futon(T, p, {w, d, h}, q = p) {
  p.soft(w, h, d, 5, '#efeee9', 0, h / 2, 0);                                       // mattress
  p.soft(w * .56, 9, 34, 4.4, '#bdb9c9', 0, h + 3.6, -d / 2 + 25);                  // pillow
  rumpledQuilt(T, q, {w, d, h});
  p.soft(18, 6, 24, 2.8, '#c9b9a4', w * .39, h + 2.6, -d / 2 + 14, -.2);             // small cushion, beside the pillow
}

function platform(T, p, {w, d, h}) {
  p.box(w, h - 1, d, '#4f2418', 0, (h - 1) / 2, 0);
  const n = Math.max(4, Math.round(w / 13)), bw = w / n;                            // boards along the room
  const tones = ['#6a3220', '#5d2a1c', '#743923', '#642e1e'];
  for (let i = 0; i < n; i++) p.box(bw - .5, 1, d, tones[i % tones.length], -w / 2 + bw * (i + .5), h - .5, 0);
  for (const s of [-1, 1]) p.box(w, 2.4, .8, '#8a4a2b', 0, h - 1.4, s * (d / 2 - .4));   // nosing
  cornerPile(T, p, -w / 2 + 2, h, -d / 2 + 2);
}

function laptray(T, p, {w, d, h}) {
  p.soft(w, 2.4, d, 1.1, '#d9a86c', 0, h - 1.2, 0);
  for (const sx of [-1, 1]) p.box(2, h - 2, d * .8, '#c08a4f', sx * (w / 2 - 4), (h - 2) / 2, 0);
  p.soft(30, 1.6, 21, .7, '#5b5e62', -4, h + .8, 3);                                // laptop, screen dark
  p.box(30, 20, 1, '#3a3d42', -4, h + 10.6, -8, -.16);
  p.box(27, 17, .3, '#15171b', -4, h + 10.7, -7.3, -.16);
  const x = w / 2 - 8, z = -d / 2 + 8;                                              // table lamp
  p.cyl(5, 5.5, 1.4, '#8c6b45', x, h + .7, z);
  p.cyl(.8, .8, 15, '#8c6b45', x, h + 8.4, z, 8);
  p.add(new T.CylinderGeometry(5, 7.6, 10, 18, 1, true), '#efe2bf', x, h + 19, z);
}

// Pleated cloth that stays within the record's depth; hem and top may vary along the width.
function curtain(T, p, {w, h, d}, {tone, sprig, hem = () => 0, top = () => h}) {
  const cols = Math.max(24, Math.round(w / 1.6)), amp = Math.min(2.2, d / 2 - .5);
  const geo = new T.PlaneGeometry(w, 1, cols, 1), pos = geo.attributes.position;
  const folds = Math.max(3, Math.round(w / 13));
  const zAt = x => amp * Math.sin((x / w + .5) * folds * Math.PI * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), up = pos.getY(i) > 0;
    pos.setXYZ(i, x, up ? top(x) : hem(x), zAt(x));
  }
  geo.computeVertexNormals();
  p.add(geo, tone);
  for (let row = 0, y = 12; y < h - 8; y += 17, row++) {
    for (let x = -w / 2 + 4 + (row % 2) * 6; x < w / 2 - 3; x += 13) {
      if (y < hem(x) + 4 || y > top(x) - 4) continue;
      const slope = (zAt(x + .5) - zAt(x - .5));
      for (const face of [-1, 1])
        p.add(new T.CircleGeometry(1.7, 6), sprig, x, y, zAt(x) + face * .25, 0, -Math.atan(slope), 0, .7, 1.3, 1);
    }
  }
  p.box(w, 3.4, Math.min(3.4, d), tone, 0, top(-w / 2) - 1.7, 0);                  // gathered heading
  p.box(w, 1.8, 1.8, '#8d8d8d', 0, h + 2, 0);                                      // rail
}

// A shirt on a hanger, seen side-on along the rail: sloping shoulders, then a straight body.
function shirt(T, p, x, top, len, width, thick, color, dz = 0) {
  const half = width / 2, s = new T.Shape();
  s.moveTo(-2.4, 0);
  s.quadraticCurveTo(-half * .8, -2.5, -half, -10);
  s.lineTo(-half * .86, -len);
  s.quadraticCurveTo(0, -len - 3, half * .86, -len);
  s.lineTo(half, -10);
  s.quadraticCurveTo(half * .8, -2.5, 2.4, 0);
  s.closePath();
  p.add(new T.ExtrudeGeometry(s, {depth: thick, bevelEnabled: false, curveSegments: 4}), color, x - thick / 2, top, dz, 0, Math.PI / 2, 0);
  p.add(new T.TorusGeometry(2, .35, 5, 10, Math.PI * 1.5), '#9a9ea3', x, top + 4.4, dz, 0, Math.PI / 2, 0);   // hook
  p.box(.5, 3, .5, '#9a9ea3', x, top + 1.4, dz);
}

function garmentrack(T, p, {w, d, h}) {
  const al = '#c7c9cc';
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 1.5);
    p.cyl(1.5, 1.5, h, al, x, h / 2, -d * .2, 10);
    p.cyl(1.5, 1.5, d - 3, al, x, 4, 0, 10, Math.PI / 2);
    p.cyl(1.3, 1.3, h * .6, al, x, h * .3, d * .3, 10);
  }
  p.cyl(1.5, 1.5, w, al, 0, h, -d * .2, 10, 0, 0, Math.PI / 2);
  const tones = ['#f7f7f4', '#dfe3e8', '#f1efe8', '#2f5f9e', '#f7f7f4', '#b9c3cc', '#eceae4'];
  for (let k = 0; k < 7; k++)
    shirt(T, p, -w * .36 + k * w * .12, h - 6, 66 + (k * 7) % 13, d * .56, 5.4, tones[k], -d * .2);
  for (let k = 0; k < 6; k++) p.box(.8, 22, 10, '#c9e6ea', w * .05 + k * 5, h - 12, -d * .2 + d * .36);
}

// A shirt on its hanger, seen face on: sloping shoulders, sleeves hanging straight down with a
// gap to the body, a neck notch and a level hem.
function hung(T, p, x, top, len, half, color) {
  const s = new T.Shape(), right = [[2.6, -.5], [half, -7], [half, -len * .7], [half * .72, -len * .7],
    [half * .66, -17], [half * .62, -23], [half * .66, -len]];
  s.moveTo(0, -4);
  for (const [a, b] of right) s.lineTo(a, b);
  for (const [a, b] of right.reverse()) s.lineTo(-a, b);
  s.closePath();
  p.add(new T.ExtrudeGeometry(s, {depth: 1.2, bevelEnabled: false}), color, x - .6, top, 0, 0, Math.PI / 2, 0);
  p.add(new T.TorusGeometry(2, .35, 5, 10, Math.PI * 1.5), '#9a9ea3', x, top + 4.4, 0, 0, Math.PI / 2, 0);   // hook
  p.box(.5, 3, .5, '#9a9ea3', x, top + 1.4, 0);
}

function dryrack(T, p, {w, d, h, color}) {
  p.cyl(1.5, 1.5, w, color || '#b9bec3', 0, h, 0, 10, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) p.cyl(1, 1, 280 - h, '#b9bec3', sx * (w / 2 - 5), h + (280 - h) / 2, 0, 8);
  // Thin cloth in muted colours, and narrow enough to clear the wash he hangs 15 cm in front.
  const tones = ['#cbbd8a', '#d3d4d1', '#55575d', '#8298ab', '#aab8c4'];
  const half = Math.min(24, d * .9) / 2;
  for (let k = 0; k < 5; k++) hung(T, p, -w / 2 + w * (k + .7) / 5.4, h - 6, 56 + (k % 2) * 8, half, tones[k]);
}

function suitcase(T, p, {w, d, h}) {
  for (const [x, hh, body, rib] of [[-w * .25, h - 8, '#33333a', '#1d1d22'], [w * .26, h * .83 - 8, '#57453f', '#3a2d29']]) {
    p.soft(w * .47, hh, d - 2, 6, body, x, hh / 2 + 3, 0);
    for (const k of [-.24, 0, .24]) p.box(2.2, hh - 12, d - 1, rib, x + k * w * .47, hh / 2 + 3, 0);
    p.add(new T.TorusGeometry(w * .08, 1, 6, 14, Math.PI), '#8a8a8e', x, hh + 3, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      p.cyl(1.7, 1.7, 2, '#111', x + sx * w * .17, 1.7, sz * (d / 2 - 4), 10, 0, 0, Math.PI / 2);
  }
}

function dehumid(T, p, {w, d, h}) {
  p.soft(w, h - 2, d, 6, '#f3f1ec', 0, h / 2 + 1, 0);
  p.soft(w * .84, h * .5, 2, .9, '#6d4c41', 0, h * .37, -d / 2 + .4);               // front panel
  for (let k = 0; k < 6; k++) p.box(w * .64, .8, 1.4, '#9d9b95', 0, h - .6, -d * .28 + k * d * .11);   // top louvres
  p.box(w * .42, 2.6, .8, '#9e9e9e', 0, h * .86, -d / 2 - .1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl(1.6, 1.6, 2, '#333', sx * (w / 2 - 6), 1, sz * (d / 2 - 5), 8);
}

function shoes(T, p, {w, d, h}) {
  for (const sx of [-1, 1]) {
    const x = sx * w * .24;
    const dome = (rx, ry, rz, color, y, z) =>
      p.add(new T.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, 0, 0, 0, rx, ry, rz);
    p.add(new T.CylinderGeometry(w * .19, w * .2, 2.4, 14), '#77706a', x, 1.2, 0, 0, 0, 0, 1, 1, d / (w * .4));   // sole
    dome(w * .185, h * .62, d * .48, '#2b2b2d', 2.2, 0);                             // toe and vamp
    dome(w * .17, h * .72, d * .24, '#323235', h * .24, d * .22);                    // heel collar
    p.add(new T.CircleGeometry(w * .11, 14), '#121213', x, h * .98, d * .24, -Math.PI / 2, 0, 0, 1, 1.4, 1);
  }
}

// The living room's detailed floor fan, turned to face -z like the one it replaces.
function standingFan(T, p, {w, d, h}) {
  const temp = new T.Group();
  fan(T, temp, Math.min(w, d / .94), h);
  for (const mesh of temp.children) {
    mesh.geometry.rotateY(Math.PI);
    p.coloured(mesh.geometry);
    mesh.geometry.dispose(); mesh.material.dispose();
  }
}

// Bay-window curtains stop at the desk top.
const bayCurtain = (T, p, f) => curtain(T, p, f, {tone: '#b4bca6', sprig: '#dfe0c9', hem: () => 62});
// 客廳掃描-5: the desk's wooden chair with a patterned navy cushion and a grey jacket over its back.
// He eats on it and steps in from the side (owner_life.js), so the arms stop short of the front half.
// The cushion top stays 3 cm over half height, where the seated poses expect it.
function deskChair(T, p, {w, d, h}) {
  const wood = '#a9743f', dark = '#7d5330', seat = Math.min(46, h * .5), x = w / 2 - 3.5, z = d / 2 - 4.5;
  for (const sx of [-1, 1]) {
    p.box(3.6, h - 4, 3.6, wood, sx * (x - 2), (h - 4) / 2, -z);                      // back post
    p.box(3.6, seat - 4, 3.6, wood, sx * x, (seat - 4) / 2, z - 3);                    // front leg
    p.soft(5, 3, 13, 1.2, dark, sx * (x - 1), seat + 19, -z + 7);                      // short arm at the back
    p.box(2, 2, d - 14, dark, sx * (x - 1), 16, 0);                                    // stretcher
  }
  p.box(w - 8, 4, d - 8, wood, 0, seat - 4, 0);                                       // seat frame
  p.soft(w - 11, 6, d - 12, 2.8, '#2b3858', 0, seat, 1);                               // cushion
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if ((i + j) % 2 === 0)
    p.box(2.6, .4, 2.6, '#d9d7d0', i * (w - 17) / 5, seat + 2.9, 1 + j * (d - 18) / 5, 0, .78);
  for (let k = 0; k < 2; k++) p.box(w - 11, 5, 2.4, wood, 0, seat + 17 + k * 12, -z);
  p.soft(w - 8, 6, 4.5, 2, dark, 0, h - 4, -z);                                        // top rail
  p.soft(w - 9, 30, 4, 1.8, '#8b8f94', 0, h - 15, -z - 2.2);                           // jacket down the back
  p.soft(w - 13, 22, 3, 1.4, '#83878d', 0, h - 12, -z + 2.4);                          // and over the front
  p.box(w - 9, 3, 8, '#94989d', 0, h - 1, -z);
  for (const sx of [-1, 1]) p.box(6, 26, 3.4, '#7c8086', sx * (w / 2 - 5), h - 30, -z - 1.8, 0, 0, sx * -.09);   // sleeves
}

// 客廳掃描-9: the black folding chair with its grey-centred seat.
function foldingChair(T, p, {w, d, h}) {
  const black = '#1b1d1f', seat = Math.min(46, h * .5), x = w / 2 - 3.5, L = Math.hypot(seat, d * .62);
  const tilt = Math.atan2(d * .62, seat);
  for (const sx of [-1, 1]) {
    for (const way of [-1, 1]) p.cyl(1.5, 1.5, L, black, sx * (x - (way > 0 ? 2.6 : 0)), seat / 2, 0, 8, way * tilt);
    p.cyl(1.5, 1.5, h - seat, black, sx * x, seat + (h - seat) / 2, -d * .41, 8, -.04);
  }
  for (const z of [-d * .31, d * .31]) p.cyl(1.2, 1.2, w - 7, black, 0, 1.6, z, 8, 0, 0, Math.PI / 2);
  p.soft(w - 6, 6, d * .82, 3, black, 0, seat, 1);
  p.add(new T.CylinderGeometry(w * .27, w * .27, .5, 18), '#62676a', 0, seat + 3.1, 2);
  p.soft(w - 6, 22, 6, 3, black, 0, h - 13, -d * .41);
  p.soft(w - 18, 12, 1.4, .7, '#62676a', 0, h - 13, -d * .41 + 3.4);
}

const BY_ID = {
  '和室-4': futon, '和室-3': platform, '和室-5': laptray,
  '浴廁-2': toilet, '臥室1-8': suitcase, '臥室1-11': garmentrack, '臥室1-14': dehumid,
  '陽台-12': dryrack, '玄關-3': shoes,
  '臥室1-4': bayCurtain, '臥室1-5': bayCurtain,
  '和室-6': (T, p, f) => curtain(T, p, f, {tone: '#bdb6a3', sprig: '#a59d89',
    // cut out beside the window air-conditioner, as before
    top: x => x > f.w * .42 ? Math.min(89, f.h) : f.h}),
};
const CATEGORY = {
  '和室-4': 'futon', '和室-3': 'platform', '和室-5': 'laptray', '和室-6': 'curtain',
  '浴廁-2': 'toilet', '臥室1-4': 'curtain', '臥室1-5': 'curtain', '臥室1-8': 'suitcase',
  '臥室1-11': 'garmentrack', '臥室1-14': 'dehumid', '陽台-12': 'dryrack', '玄關-3': 'shoes',
};
export const ROOM_PHOTO_IDS = Object.freeze([...Object.keys(CATEGORY), '臥室1-15']);

// Fills g and returns true for the items matched here; false leaves the original builder in charge.
export function makeRoomPhoto(T, g, f) {
  const isFan = f.id === '臥室1-15' && f.category === 'fan';
  if (!isFan && CATEGORY[f.id] !== f.category) return false;     // ids reused by a user's own item stay as drawn
  const key = `${f.category}:${f.w}:${f.d}:${f.h}`;
  let entry = built.get(f.id);
  if (!entry || entry.key !== key || entry.T !== T) {
    entry?.geo.dispose();
    entry?.quilt?.dispose();
    const p = parts(T), quilt = f.id === '和室-4' ? parts(T) : null;
    (isFan ? standingFan : BY_ID[f.id])(T, p, f, quilt ?? undefined);
    entry = {key, T, geo: p.geometry(), quilt: quilt?.geometry()};
    built.set(f.id, entry);
  }
  g.add(meshOf(T, entry.geo));
  if (entry.quilt) {
    const quilt = meshOf(T, entry.quilt);
    quilt.name = 'futon-quilt';
    quilt.raycast = () => {};           // the bed-making quilt lies on the mattress, not on this one
    g.add(quilt);
  }
  return true;
}

// One quilt at a time on the 和室 mattress: the thrown-back one is put away once he has made the bed (the made
// quilt stays out). Called before each frame is drawn. His night's blanket is on the daybed, another bed.
const quilts = new WeakMap();      // scene -> the made quilt, once found
export function restQuilts(scene, activity) {
  let seen = quilts.get(scene);
  if (!seen) quilts.set(scene, seen = {tick: 0, made: null, thrown: null});
  const find = (key, name) => {
    let top = seen[key];
    while (top?.parent) top = top.parent;
    if (top !== scene) seen[key] = null;
    // Looked for every frame while he makes the bed, otherwise now and then (the list is long).
    if (!seen[key] && (activity === 'bed' || seen.tick % 40 === 0)) seen[key] = scene.getObjectByName(name) ?? null;
    return seen[key];
  };
  const made = find('made', 'house-quilt'), thrown = find('thrown', 'futon-quilt');
  seen.tick++;
  if (thrown) thrown.visible = !made?.visible;
}

// Things fixed to a wall go with it: not drawn in front of a see-through outside wall or a lowered one.
let wallsSolid = true;
const hungShown = o => (o.userData.wallHung !== 'outside' || wallsSolid) && (globalThis.__wallF ?? 1) * 280 >= o.userData.top;
export function showWallThings(scene, solid = wallsSolid) {
  wallsSolid = solid;
  scene.traverse(o => { if (o.userData.wallHung) o.visible = hungShown(o); });
}
function onWall(mesh, where, top) {
  Object.assign(mesh.userData, {wallHung: where, top});
  mesh.visible = hungShown(mesh);
  mesh.raycast = () => {};
  return mesh;
}

/* ---------- round 2: pieces the page already draws, merged into one mesh, plus what stands there ---------- */

// The white desk lamp on its long pole, clamped at the desk's end nearest the built-in cabinet.
function deskLamp(T, p, {w, d, h}) {
  const x = -w / 2 + 5, z = d / 2 - 6, top = h + 88;
  p.soft(7, 6, 7, 1.5, '#8d9296', x, h - 1, z);                                      // clamp
  p.cyl(1.1, 1.1, top - h, '#b9bec3', x, (top + h) / 2, z, 8);
  p.box(17, 1.6, 1.6, '#b9bec3', x + 7, top - 1, z - 4, 0, .5);                      // arm over the desk
  p.add(new T.SphereGeometry(1, 16, 8), '#f2f1ec', x + 17, top - 1, z - 10, 0, .5, 0, 12, 3.2, 6);
  p.add(new T.CircleGeometry(1, 16), '#fdf3cf', x + 17, top - 4.3, z - 10, Math.PI / 2, 0, 0, 9, 4.4, 1);
}

// Folded canopy and a soft liner in the dog stroller's basket.
function strollerCloth(T, p, {w, d}) {
  p.soft(w - 18, 5, d * .4, 2.4, '#b9a496', 0, 42, -d * .05);                        // liner
  p.add(new T.CylinderGeometry(w * .36, w * .36, d * .2, 16, 1, true, -Math.PI / 2, Math.PI), '#9a9a9d',
    0, 59, d * .17, -Math.PI / 2, 0, 0, 1, 1, .7);                                    // half-open hood
}

// Folded clothes on the bedroom cart, which always carries a pile.
function cartClothes(T, p, {w, d, h}) {
  [['#e9e7e0', 0], ['#7d8894', 6], ['#c9d3dc', 11.5]].forEach(([tone, up], i) =>
    p.soft(w * (.86 - i * .1), 6, d * (.86 - i * .08), 2.8, tone, (i - 1) * 2, h + 2 + up, 0, (i - 1) * .14));
}

// A multipack of water bottles on the built-in cabinet's counter.
function counterWater(T, p, {w, d}) {
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const x = -w * .36 + i * 6, z = -d / 2 + 4 + j * 6;
    p.cyl(2.8, 2.8, 17, '#cfe2ec', x, 90, z, 10);
    p.cyl(1.1, 1.6, 2.4, '#3f78b5', x, 99.6, z, 8);
  }
  p.box(18.4, 7, 12.4, '#3f78b5', -w * .36 + 6, 89, -d / 2 + 7);                      // plain wrap
}

// The shoe cabinet's wooden north end, with the blue-and-white tote that hangs there.
function shoeCabinetEnd(T, p, {w, d, h}) {
  const x = -w / 2, depth = d - 23;
  p.box(.9, h - 6, depth, '#c98f4f', x - .35, h / 2, d / 2 - depth / 2);
  p.soft(3, 30, 26, 1.4, '#ecebe4', x - 2.2, h - 36, 6);
  for (const [y, z, long] of [[-44, 0, 13], [-37, 9, 11], [-30, 1, 15]]) p.box(.5, 3.4, long, '#2d4f8c', x - 3.9, h + y, z, .18);
  for (const z of [-1, 13]) p.box(1, 21, 1.6, '#2d4f8c', x - 1.6, h - 12, z, z < 6 ? .24 : -.24);
}

// Water heater: ribbed stainless exhaust, front dials and vents, a coiled hose above and the teal bag hung below.
function heaterWall(T, p, {w, d, h, elev = 135}) {
  for (let y = h + 6; y < 280 - elev - 4; y += 9) p.cyl(5.7, 5.7, 2.2, '#9aa3aa', 0, y, 2, 12);
  for (let k = -3; k <= 3; k++) p.box(1.4, 5, .6, '#8d9294', k * 3.4, h * .72, -d / 2 - .4);
  for (const x of [-w * .28, w * .28]) p.cyl(2.3, 2.3, 1.6, '#c9ced3', x, h * .17, -d / 2 - 1, 12, Math.PI / 2);
  for (let k = 0; k < 2; k++) p.add(new T.TorusGeometry(8.4 - k * 1.6, .8, 6, 20), '#3b3f42', -w * .26, h + 24 - k, d / 2 - 1.5 - k);
  p.soft(24, 17, 7, 3, '#57b7b0', 0, -23, -4.5);
  p.box(24.4, 3, 7.4, '#e8e6df', 0, -20, -4.5);
  for (const x of [-7, 7]) p.box(1.2, 13, 1.2, '#e8e6df', x, -9, -4.5, 0, 0, x * .03);
}

// The washitsu's upper cupboard: framed doors, round knobs and a moulding under the ceiling.
function upperDoors(T, p, {w, d, h}) {
  const nd = Math.max(1, Math.round(w / 50)), door = w / nd, z = -d / 2 - .55, trim = '#9a6232';
  for (let k = 0; k < nd; k++) {
    const x = -w / 2 + door * (k + .5);
    for (const y of [7, h - 9]) p.box(door - 8, 2, .7, trim, x, y, z);
    for (const sx of [-1, 1]) p.box(2, h - 14, .7, trim, x + sx * (door / 2 - 5), h / 2 - 1, z);
    const knob = x + (k % 2 ? -door * .4 : door * .4);
    p.cyl(2, 2, 1.2, '#b98d2c', knob, 8, -d / 2 - .9, 10, Math.PI / 2);
  }
  p.box(w, 3, 1.2, '#b07a42', 0, h - 1.6, -d / 2 - .4);
}

/* ---------- the study corner: shelf, peg board, wire rack, backpack (front = -z) ---------- */

// The board over the desk: a box with its lid, jars, books of different heights, things hung under it.
function deskShelf(T, p, {w, d}) {
  p.box(w, 3, d, '#b07a45', 0, 1.5, 0);
  for (const s of [-1, 1]) {
    p.box(2.4, 12, 1.6, '#8c9095', s * w * .38, -6, d / 2 - 1);
    p.box(2.4, 1.6, d * .7, '#8c9095', s * w * .38, -.8, d * .12);
    p.box(1.4, 1.4, 19, '#8c9095', s * w * .38, -6, d * .1, -.66);
  }
  for (let k = 0; k < 4; k++) {                                  // glass jars with metal lids
    const x = -w * .42 + k * 9.6, h = 8 + (k % 3) * 1.6;
    p.cyl(3.9, 3.9, h, '#cfe0e4', x, 3 + h / 2, k % 2 * 2 - 1, 12);
    p.cyl(3.2, 3.2, 1.6, '#a9a49a', x, 3.8 + h, k % 2 * 2 - 1, 12);
  }
  const bx = w * .03;                                            // green box, lid and hand hole
  p.box(34, 25, d * .72, '#69b545', bx, 15.5, 1);
  p.box(35.2, 5, d * .76, '#5aa339', bx, 29, 1);
  p.box(10, 2.4, .6, '#2f5a20', bx, 29, 1 - d * .38);
  p.box(22, 3, .5, '#f1f3ee', bx - 2, 16, 1 - d * .36);
  [[w * .2, 32, 3.6, '#33415c', 0], [w * .235, 35, 3.2, '#b08a3a', 0], [w * .265, 27, 2.6, '#8d3b34', 0],
    [w * .292, 29, 2.8, '#d8d2c4', .12]].forEach(([x, h, t, c, lean]) => {
    p.box(t, h, d * .62, c, x + lean * h / 2, 3 + h / 2, 1, 0, 0, -lean);
    p.box(t + .2, 1.6, d * .63, '#e8dfc8', x + lean * h * .72, 3 + h * .74, 1, 0, 0, -lean);
  });
  [['#c9463d', 26, 0], ['#f3f1ea', 23, 2.4], ['#3f6d8e', 24, 4.8]].forEach(([c, len, y]) =>
    p.box(len - 3, 2.2, d * .66, c, w * .4, 4.1 + y, 0, 0, y * .012));
  p.add(new T.TorusGeometry(6.5, 1.1, 6, 18, Math.PI), '#1d1f22', -w * .24, -9, -d * .2);   // headphones
  for (const s of [-1, 1]) p.cyl(2.8, 2.8, 2.6, '#2b2e33', -w * .24 + s * 6.5, -10.5, -d * .2, 10, 0, 0, Math.PI / 2);
  p.box(1.2, 6, 1.2, '#1d1f22', -w * .24, -1.5, -d * .2);
  p.box(.8, 9, .8, '#2a2a2c', w * .3, -4.5, -d * .28);           // a small round charm on a cord
  p.cyl(2.6, 2.6, 1.2, '#7cb342', w * .3, -10.5, -d * .28, 14, Math.PI / 2);
}

// The white framed board of keys and small tools.
function keyBoard(T, p, {w, d, h}) {
  const face = -d / 2 - .2;
  p.box(w - 3, h - 3, d * .6, '#eef0ee', 0, h / 2, .2);
  for (const s of [-1, 1]) {
    p.box(2, h, d, '#d9d4c8', s * (w / 2 - 1), h / 2, 0);
    p.box(w - 4, 2, d, '#d9d4c8', 0, h / 2 + s * (h / 2 - 1), 0);
  }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++)         // peg holes
    p.box(.9, .9, .3, '#b9bdba', -w * .36 + i * w * .18, 6 + j * (h - 12) / 6, face + .5);
  const ring = (x, y, r, c) => p.add(new T.TorusGeometry(r, .45, 5, 14), c, x, y, face - .6);
  [[-.3, .83, '#c9a227'], [-.06, .8, '#9aa0a6'], [.19, .84, '#9aa0a6'], [.33, .62, '#c9a227']].forEach(([u, v, c], k) => {
    const x = u * w, y = v * h;                                  // bunches of keys
    ring(x, y, 1.9, '#8a8f95');
    for (const [dx, a] of [[-1.1, -.22], [1.2, .26]]) {
      p.box(.9, 6 + k % 2 * 2, .5, c, x + dx, y - 5, face - .8, 0, 0, a);
      p.cyl(1.3, 1.3, .6, c, x + dx * .55, y - 2.4, face - .8, 10, Math.PI / 2);
    }
  });
  for (const s of [-1, 1]) {                                     // scissors
    ring(-w * .25 + s * 2.2, h * .4, 2.1, '#d96b2b');
    p.box(.8, 12, .5, '#8a8f95', -w * .25 - s * .2, h * .4 + 7.5, face - .8, 0, 0, s * .26);
  }
  p.cyl(1.5, 1.5, 9, '#b9342c', -w * .03, h * .42, face - 1.2);  // screwdriver
  p.cyl(.5, .5, 9, '#8a8f95', -w * .03, h * .42 + 9, face - 1.2, 8);
  p.add(new T.TorusGeometry(5.5, .9, 5, 20), '#202226', w * .19, h * .33, face - .8, 0, 0, 0, .7, 1.5);   // strap
  p.box(3.2, 4, 1.2, '#3a3d42', w * .19, h * .19, face - .8);
  [[-.33, .2, '#dfe6e8'], [.0, .18, '#e9e2cf'], [.36, .28, '#dfe6e8']].forEach(([u, v, c]) => {   // small bags
    p.box(6.5, 8, .7, c, u * w, v * h, face - .5, 0, 0, u * .2);
    p.box(3, 3, .5, '#4a4d52', u * w, v * h - 1, face - 1.1, 0, 0, .5);
    p.box(6.5, 1.1, .9, '#c4cbce', u * w, v * h + 4, face - .5, 0, 0, u * .2);
  });
}

// An egg shape, for helmets, caps and soft bags.
const blob = (T, p, rx, ry, rz, color, x, y, z, ax = 0, ay = 0, az = 0, seg = 14) =>
  p.add(new T.SphereGeometry(1, seg, Math.ceil(seg * .65)), color, x, y, z, ax, ay, az, rx, ry, rz);

// The black wire rack by the door with what is kept on it.
function entryRack(T, p, {w, d, h}) {
  const gap = (h - 14) / 4, level = k => 10 + k * gap;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.cyl(1.25, 1.25, h, '#1e1e1e', sx * (w / 2 - 1.5), h / 2, sz * (d / 2 - 1.5), 10);
  for (let k = 0; k < 5; k++) {
    const y = level(k);
    for (const s of [-1, 1]) {
      p.box(w - 3, 2, .8, '#2c2c2c', 0, y, s * (d / 2 - 1.5));
      p.box(.8, 2, d - 3, '#2c2c2c', s * (w / 2 - 1.5), y, 0);
    }
    for (let j = 0; j < 13; j++) p.box(.6, .6, d - 3, '#3a3a3a', -w / 2 + 3 + j * (w - 6) / 12, y + .6, 0);
  }
  // Top: the black helmet with its visor, a cream box, a dark case.
  blob(T, p, 14, 12, 15, '#141416', w * .24, h + 9, 0, 0, 0, 0, 18);
  blob(T, p, 11, 4.2, 6, '#3d4650', w * .24, h + 9, -11.5);
  p.box(17, 3, 18, '#202024', w * .24, h - .2, 0);
  p.box(w * .28, 17, d * .66, '#e7e1d3', -w * .07, h + 9, 1);
  p.box(w * .285, 1, d * .67, '#bdb6a5', -w * .07, h + 13.5, 1);
  blob(T, p, 7, 11, 9, '#2c363c', -w * .36, h + 10, 0);
  // Fourth shelf: books, standing at their own heights, the last one leaning.
  const colours = ['#e6e8ea', '#7fa8c9', '#d8a86a', '#b9423c', '#d9cf82', '#98a4ab'];
  let x = -w / 2 + 5;
  for (let k = 0; k < 10; k++) {
    const t = 1.9 + (k * 7 % 4) * .35, tall = 19 + (k * 5 % 6) * 1.4, lean = k === 9 ? .2 : 0;
    p.box(t, tall, d * .52, colours[k % 6], x + t / 2 + lean * tall / 2, level(3) + 1 + tall / 2, -d * .08, 0, 0, -lean);
    x += t + .35;
  }
  // Two flat white device boxes with their lids.
  for (const [y, bw] of [[4, w * .46], [11, w * .5]]) {
    p.box(bw, 5.4, d * .82, '#f4f4f2', w * .2, level(3) + y, -1);
    p.box(bw + .2, .6, d * .83, '#c9cacb', w * .2, level(3) + y + 1.2, -1);
  }
  // Third: a black cap and a white case.
  blob(T, p, 10, 7.5, 11, '#1b1b1d', -w * .08, level(2) + 7, 2);
  p.box(12, 1.2, 9, '#1b1b1d', -w * .08, level(2) + 4, -9, .12);
  p.box(w * .3, 15, d * .6, '#e4e4e1', w * .24, level(2) + 8.5, 0);
  p.box(6, 2, 1, '#8d9094', w * .24, level(2) + 16, 0);
  // Second: a small three-drawer unit and a soft grey bag.
  for (let k = 0; k < 3; k++) {
    p.box(w * .32, 8.6, d * .62, '#d8c29c', -w * .25, level(0) + 5.6 + k * 9.4, 0);
    p.box(7, 1.4, 1, '#8b6f4a', -w * .25, level(0) + 7 + k * 9.4, -d * .32);
  }
  blob(T, p, 14, 12, 13, '#8b9095', w * .2, level(1) + 11, 1);
  blob(T, p, 10, 9, 12, '#5d6e86', w * .2, level(0) + 10, 0);
  // A black bag hanging from the side by its strap.
  blob(T, p, 10, 13, 3.6, '#1a1a1c', w / 2 - 12, level(1) + 14, -d / 2 - .5);
  p.add(new T.TorusGeometry(7, .8, 5, 16, Math.PI), '#232326', w / 2 - 12, level(1) + 25, -d / 2 - .5, 0, 0, 0, 1, 1.5);
}

// The black backpack that lies on the wooden trolley beside the desk.
function backpack(T, p, {w, d, h}) {
  blob(T, p, w * .4, 9, d * .38, '#1c1e22', 0, h + 8.5, 1, 0, .12, .05, 18);
  blob(T, p, w * .26, 6, d * .27, '#2a2d33', -w * .08, h + 13.5, -1, 0, .12, 0);
  p.box(w * .42, .7, .9, '#777c84', -w * .08, h + 19.2, -d * .06, 0, .12);      // zip
  p.add(new T.TorusGeometry(9, 1.1, 5, 20), '#121316', w * .2, h + 16, 2, Math.PI / 2, 0, .1, 1.25, .8, 1);
  p.add(new T.TorusGeometry(4, .9, 5, 12, Math.PI), '#121316', -w * .39, h + 9, 1, 0, Math.PI / 2);
}

// id -> [category it must still have, what to add]
const REFINE = {
  '客廳掃描-5': ['chair', deskChair, true], '客廳掃描-9': ['chair', foldingChair, true],   // true: replaces the block chair
  '書桌-1': ['workdesk', deskLamp], '書桌-2': ['wallshelf', deskShelf, f => f.load === 'waveshare'], '書桌-3': ['pegboard', keyBoard, true], '書桌-4': ['painting'],
  '玄關-2': ['wirerack', entryRack, f => f.load === 'entry'], '玄關-4': ['shoecab', shoeCabinetEnd], '玄關-5': ['storebox'],
  '餐廳-2': ['painting'], '餐廳-3': ['wallclock'], '餐廳-4': ['mobilecab', backpack], '餐廳-5': ['dogstroller', strollerCloth],
  '餐廳-6': ['hutch', counterWater], '客廳-5': ['sidetable'], '臥室1-6': ['rack', cartClothes],
  '陽台-6': ['heater', heaterWall], '和室-1': ['wallcab', upperDoors],
  // Kitchen: nothing here stands where a scene puts its cups, pans or bowls.
  '廚房-7': ['basecab', toolRail, false, 'outside'], '廚房-8': ['sink', drainShelf, false, 'outside'],
  '廚房-12': ['rack', kitchenRack, true], '廚房-13': ['pantry', pantryCabinet, true], '廚房-14': ['fridge', fridgeFront],
  '臥室1-2': ['studydesk', dressingThings], '陽台-11': ['toolshelf', laundryShelf, true],
};
export const ROOM_REFINE_IDS = Object.freeze(Object.keys(REFINE));

// Plain opaque meshes only: textured, see-through, grouped and animated parts stay as they are.
const plain = m => m.isMesh && !m.children.length && !Array.isArray(m.material) &&
  m.material.isMeshLambertMaterial && !m.material.map && !m.material.transparent && !m.material.vertexColors;

// Call after the page has built an item: fewer draw calls, and the details from the photos.
// `merge: false` keeps the page's pieces apart and adds only the new details (tools/furniture_audit
// measures clearance piece by piece; one merged mesh would be one box round the whole item).
export function refineRoomItem(T, g, f, {merge = true} = {}) {
  const spec = REFINE[f.id];
  if (!spec || spec[0] !== f.category) return false;
  // true or a test on the record: this drawing takes the place of the page's blocks.
  const replaces = typeof spec[2] === 'function' ? spec[2](f) : spec[2];
  if (typeof spec[2] === 'function' && !replaces) return false;
  if (!merge) {
    if (replaces) {                         // one mesh per shape, so the audit measures what is drawn
      for (const m of g.children.filter(plain)) { g.remove(m); m.geometry.dispose(); }
      spec[1](T, pieceByPiece(T, g), f);
    } else if (spec[1]) {
      const p = parts(T); spec[1](T, p, f);
      const mesh = meshOf(T, p.geometry());
      g.add(spec[3] ? onWall(mesh, spec[3], 150) : mesh);
    }
    return true;
  }
  const meshes = g.children.filter(plain);
  if (!meshes.length) return false;
  const key = [f.category, f.w, f.d, f.h, f.load, f.style].join(':');
  let entry = built.get(f.id);
  if (!entry || entry.key !== key || entry.T !== T) {
    entry?.geo.dispose();
    entry?.hung?.dispose();
    const p = parts(T), wall = spec[3] ? parts(T) : null;
    for (const m of replaces ? [] : meshes) {
      m.updateMatrix();
      p.add(m.geometry.clone().applyMatrix4(m.matrix), '#' + m.material.color.getHexString());
    }
    spec[1]?.(T, wall ?? p, f);
    entry = {key, T, geo: p.geometry(), hung: wall?.geometry()};
    built.set(f.id, entry);
  }
  for (const m of meshes) { g.remove(m); m.geometry.dispose(); }
  g.add(meshOf(T, entry.geo));
  if (entry.hung) g.add(onWall(meshOf(T, entry.hung), spec[3], 150));
  return true;
}

/* ---------- fixed room finishes ---------- */

// Floors the photos show as tile, not flat colour. Returns null for rooms this module leaves alone.
const FLOORS = {'浴廁': '#d9ddda', '後陽台': '#a8957f'};
export function roomFloor(name, surface) {
  return FLOORS[name] ? surface('tile', FLOORS[name])?.clone() ?? null : null;
}

// The pieces of rooms_floor.js, each drawn about its own plan position.
const DRAW = {
  'room-corner': (T, p, x, z) => {
    x -= 1;
    p.soft(34, 44, 28, 2, '#232326', x, 22, z);                                      // small black cabinet
    p.box(.6, 38, .4, '#4a4a50', x, 22, z + 14.2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(2.6, 28, 2.6, '#a8713f', x + sx * 12, 58, z + sz * 9);
    p.soft(30, 3, 24, 1.3, '#b98350', x, 73, z);                                     // wooden stool
    p.add(new T.LatheGeometry([[4, 0], [9, 2], [11, 7]].map(([r, y]) => new T.Vector2(r, y)), 14), '#f4f4ef', x, 74.6, z);
    p.cyl(.7, .7, 22, '#2b2b2e', x + 13, 85, z - 8, 8);                              // clip lamp
    p.add(new T.CylinderGeometry(3, 6, 9, 12, 1, true), '#c7ccd0', x + 11, 93, z - 4, .9, 0, .5);
  },
  'room-fan': (T, p, x, z) => {
    p.cyl(8, 9, 2.4, '#f1f0eb', x, 1.8, z, 14);
    p.cyl(1.4, 1.6, 12, '#f1f0eb', x, 9, z, 8);
    p.add(new T.TorusGeometry(10, 1.1, 5, 18), '#e7e6e0', x, 23, z - 3);
    for (let k = 0; k < 4; k++) p.box(.6, 20, .6, '#d9d8d2', x, 23, z - 3.4, 0, 0, k * Math.PI / 4);
    p.cyl(4, 4, 5, '#f1f0eb', x, 23, z, 12, Math.PI / 2);
  },
  'room-trolley': greyTrolley,
  'room-stool': (T, p, x, z) => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) p.box(2.4, 34, 2.4, '#9a6a3c', x + a * 10, 17, z + b * 10);
    p.box(23, 1.6, 23, '#9a6a3c', x, 14, z);
    p.soft(26, 3, 26, 1.3, '#a8713f', x, 35.5, z);
    p.soft(21, 5, 19, 2.3, '#e8e4da', x, 39.5, z, .2);
    p.soft(17, 4, 15, 1.8, '#4a4d55', x + 1, 44, z, -.15);
  },
};

// Living-room patchwork foam mats in front of the TV, the runner outside the bathroom and the pieces of
// rooms_floor.js, as one mesh (plan cm).
function floorGeometry(T, cx, cy, items) {
  const p = parts(T);
  if (!items || furnished(items)) {
    const tones = ['#c9c4b6', '#8a7d6e', '#a7ab82', '#e1ded4'];
    const side = 45, x0 = 668, y0 = 224;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++)
      p.box(side - .8, .6, side - .8, tones[(i + j * 3) % 4], x0 + side * (i + .5) - cx, .5, y0 + side * (j + .5) - cy);
    p.box(112, .9, 46, '#a98f72', 296 - cx, .65, 466 - cy);                       // corridor runner
    p.box(36, .9, 40, '#c4ac8c', 256 - cx, 1.2, 467 - cy);                        // small mat at the bathroom door
  }
  for (const item of items ? standing(items) : FLOOR_ITEMS) DRAW[item.id](T, p, item.x - cx, item.y - cy);
  return p.geometry();
}
const fixed = {floor: null, tv: null, plants: null, hall: null};
// The wall between the kitchen door and the dining room, on the hall side (plan cm).
export function hallWall(T, cx, cy) {
  const p = parts(T);
  hallThings(T, p, 468.5 - cx, 513.3 - cy);
  const mesh = onWall(meshOf(T, p.geometry()), 'inside', 197);
  mesh.name = 'hall wall things';
  return mesh;
}
const floorState = items => `${furnished(items)}:${standing(items).map(i => i.id).join()}`;
export function floorMats(T, cx, cy) {
  const mesh = meshOf(T, floorGeometry(T, cx, cy));
  mesh.name = 'room mats and corners';
  fixed.floor = {T, cx, cy, mesh, state: null};
  return mesh;
}
// Follow the furniture list: nothing loose stays behind once it is removed or hidden.
export function syncRoom(items) {
  const floor = fixed.floor, any = furnished(items);
  if (floor && floor.state !== floorState(items)) {
    floor.state = floorState(items);
    const geo = floorGeometry(floor.T, floor.cx, floor.cy, items);
    floor.mesh.geometry.dispose();
    floor.mesh.geometry = geo;
    floor.mesh.visible = geo.getAttribute('position').count > 0;
  }
  for (const mesh of [fixed.tv, fixed.plants]) if (mesh) mesh.visible = any;
}

// Things that always stand on and beside the TV wall. Local frame of the tvwall group.
export function tvStanding(T, grp, {X0, length, top, F}) {
  const p = parts(T), y = 24;                                                    // low end platform
  p.add(new T.SphereGeometry(6, 14, 9), '#e99aa6', X0 + 7.5, y + 5.6, 18, 0, 0, 0, 1, .94, 1);   // kettlebell
  p.add(new T.TorusGeometry(4, 1.4, 6, 12, Math.PI), '#e99aa6', X0 + 7.5, y + 10, 18);
  for (const [dx, z] of [[4, 4], [11, 1]]) {                                     // water bottles
    p.cyl(3.1, 3.1, 18, '#bfd8e6', X0 + dx, y + 9, z, 12);
    p.cyl(3.15, 3.15, 5, '#3f78b5', X0 + dx, y + 11, z, 12);
    p.cyl(1.2, 2.2, 3.4, '#e8eef2', X0 + dx, y + 19.6, z, 10);
  }
  p.soft(30, 3, 27, 1.4, '#f1f1ee', X0 + 30, 1.6, F + 37);                       // bathroom scale
  p.box(9, .4, 5, '#3c4446', X0 + 30, 3.2, F + 31);
  const shelf = top + 4, z = F + 12;                                             // cabinet top
  p.add(new T.SphereGeometry(8, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e9e6dc', X0 + 38, shelf, z, 0, 0, 0, 1, .85, 1);
  p.soft(9, 1.2, 8, .5, '#d8d4c8', X0 + 38, shelf + .6, z + 9);                  // cap
  [['#e9b7a0', 70], ['#9fb356', 80], ['#f0c9b0', 90], ['#d9a441', length - 92]].forEach(([tone, dx], i) => {
    const r = 3.4 + (i % 2);
    p.add(new T.SphereGeometry(r, 10, 7), tone, X0 + dx, shelf + r, z);
    p.add(new T.SphereGeometry(r * .7, 9, 6), '#f2e3d4', X0 + dx, shelf + r * 2.4, z);
  });
  const mesh = meshOf(T, p.geometry());
  mesh.name = 'tv standing things';
  fixed.tv = mesh;
  grp.add(mesh);
}

// Potted plants on the back-balcony window ledge. Local frame of the canopy group.
export function ledgePlants(T, grp, {length, depth, y}) {
  const p = parts(T), z = depth * .56, size = Math.min(1, Math.abs(depth) / 35);
  const leaf = ['#5d8a45', '#7ba653', '#4d7a3c'];
  [-.4, -.27, -.16, .02, .13, .3].forEach((at, i) => {
    const x = at * length, r = (6.5 + (i % 3) * 1.3) * size, ph = 9 + (i % 2) * 4;
    p.cyl(r, r * .7, ph, i % 3 === 2 ? '#d8d3c6' : '#a9573a', x, y + ph / 2, z, 12);
    p.cyl(r * .9, r * .9, .6, '#46301f', x, y + ph + .2, z, 12);
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + i, up = ph + 4 + (k * 5 + i * 3) % (10 + (i % 3) * 8);
      p.add(new T.IcosahedronGeometry(3.6 * size, 0), leaf[(i + k) % 3],
        x + Math.cos(a) * r * .8, y + up, z + Math.sin(a) * r * .55, a, a * .7, 0, 1.5, .5, 1);
      if (k % 2 === 0) p.box(.5, up - ph, .5, '#5a6b34', x + Math.cos(a) * r * .4, y + ph + (up - ph) / 2, z + Math.sin(a) * r * .3);
    }
  });
  const mesh = meshOf(T, p.geometry());
  mesh.name = 'ledge plants';
  fixed.plants = mesh;
  grp.add(mesh);
}
