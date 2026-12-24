// Kitchen, 和室, bedroom desk and back-balcony shelf things, from the owner's photos.
// Plain shapes and colours only: nothing carries writing. Each function draws into the
// collector of rooms_photo.js (T, p, record); front = -z, units cm.

// A jar with a screw lid.
const jar = (p, x, y, z, r, h, body, lid) => {
  p.cyl(r, r, h, body, x, y + h / 2, z, 8);
  p.cyl(r * 1.04, r * 1.04, 1.6, lid, x, y + h + .8, z, 8);
};
// A bottle with shoulders, neck and cap.
const bottle = (p, x, y, z, r, h, body, cap) => {
  p.cyl(r, r, h, body, x, y + h / 2, z, 8);
  p.cyl(r * .42, r, r * .9, body, x, y + h + r * .45, z, 8);
  p.cyl(r * .42, r * .42, 2.2, cap, x, y + h + r * .9 + 1.1, z, 6);
};
// A soft lumpy shape with a flat underside: a bag, a heap of cloth.
const lump = (T, p, rx, ry, rz, color, x, y, z, turn = 0) => {
  const geo = new T.SphereGeometry(1, 10, 7), at = geo.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i), v = at.getY(i), w = at.getZ(i);
    const k = 1 + .17 * Math.sin(3.1 * u + 1.7 * w + turn) * Math.cos(2.6 * v - 2.2 * w);
    at.setXYZ(i, u * k, Math.max(-.55, v * k), w * k);
  }
  geo.computeVertexNormals();
  p.add(geo, color, x, y, z, 0, turn, 0, rx, ry, rz);
};
// The same collector turned half round, for a record whose front is its +Z.
const turned = p => ({
  box: (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => p.box(w, h, d, c, -x, y, -z, -rx, ry, -rz),
  cyl: (a, b, h, c, x, y, z, seg, rx = 0, ry = 0, rz = 0) => p.cyl(a, b, h, c, -x, y, -z, seg, -rx, ry, -rz),
  add: (geo, c, x, y, z, rx = 0, ry = 0, rz = 0, sx, sy, sz) => p.add(geo, c, -x, y, -z, -rx, ry + Math.PI, -rz, sx, sy, sz),
});

/* ---------- kitchen ---------- */

// The wooden food cabinet by the kitchen door: jars on the top and shelves, cupboards above.
// It stands against the kitchen's east wall facing west, which is +Z of its record.
export function pantryCabinet(T, out, {w, d}) {
  const p = turned(out);
  const wood = '#cf9a5c', dark = '#a9855a', top = 92;
  p.box(w, 2, d, wood, 0, 1, 0);
  for (const y of [28, 58]) p.box(w * .72, 3, d - 4.8, wood, -w * .14, y, 1.6);
  p.box(w * .26, 86, d, wood, w * .37, 45, 0);                              // the small door
  p.box(.8, 78, .6, '#8d6e63', w * .24 + .6, 45, -d / 2 - .2);
  p.cyl(1.1, 1.1, 1.4, '#8d6e63', w * .27, 52, -d / 2 - .8, 8, Math.PI / 2);
  p.box(2, 86, d, wood, -w / 2 + 1, 45, 0);
  p.box(w * .74 - 2, 86, 2, '#b98a52', -w * .13 + 1, 45, d / 2 - 1);
  p.box(w + 2, 4, d + 2, dark, 0, 90, 0);
  p.box(w - 4, 56, 1, '#f3e4c4', 0, 121, d / 2 - 2);                         // frosted panels
  for (let k = 0; k <= 4; k++) p.box(3, 56, 2, wood, -w / 2 + 1.5 + (w - 3) * k / 4, 121, d / 2 - 3);
  p.box(w, 56, d * .66, wood, 0, 178, d * .17);                              // upper cupboards
  for (const x of [-w / 4, 0, w / 4]) p.box(.8, 52, .6, '#8d6e63', x, 178, -d * .16 - .2);
  for (const x of [-w * .29, -w * .21, w * .21, w * .29]) p.cyl(1.3, 1.3, 1.6, '#c9b28a', x, 156, -d * .16 - .9, 8, Math.PI / 2);
  // Worktop: red-lidded jars in front, a white soda maker, big jars, rolls and bags behind.
  for (let k = 0; k < 5; k++) jar(p, -w / 2 + 7 + k * 8.6, top, -d * .3 + (k % 2) * 2, 3.7, 9, '#6d4a34', '#c62f28');
  p.box(11, 30, 13, '#f2f2ef', -6, top + 15, 4);
  p.cyl(5.5, 6.5, 8, '#f2f2ef', -6, top + 34, 4, 12);
  p.box(6, 14, .8, '#d5d8d6', -6, top + 12, -2.8);
  jar(p, 6, top, -6, 4.6, 14, '#d9b77d', '#e3b41f');
  jar(p, 17, top, -2, 5.6, 17, '#232427', '#151517');
  jar(p, 30, top, -7, 6, 15, '#8a5a32', '#17181a');
  jar(p, 34, top, 8, 5.4, 16, '#e9dcc0', '#e0761f');
  for (let k = 0; k < 3; k++) p.cyl(5.4, 5.4, 11, '#f7f7f5', 9 + k * 11, top + 26, 13, 12, 0, 0, Math.PI / 2);
  p.box(34, 20, 10, '#c9c4d8', 20, top + 10, 15);                             // the pack under the rolls
  lump(T, p, 11, 13, 7, '#caa243', -w / 2 + 12, top + 12, 13);                // gold bag
  lump(T, p, 7, 12, 4, '#4f9e4a', -w / 2 + 27, top + 24, 15);                 // green snack bag
  jar(p, -w / 2 + 27, top, 12, 5, 13, '#eae6dc', '#8c8f94');
  // Shelves: rows of bottles and jars.
  const tones = ['#7a4a2c', '#d8cfa9', '#f1efe8', '#3b5c41', '#c94a36', '#2d3440', '#b98a3d'];
  for (const [y, tall] of [[2, 16], [29.5, 17], [59.5, 18]])
    for (let k = 0; k < 7; k++) {
      const x = -w / 2 + 6.5 + k * 8.2, z = -d * .24 + (k % 3) * 5, c = tones[(k + Math.round(y)) % 7];
      if ((k + Math.round(y / 10)) % 3) bottle(p, x, y, z, 2.9, tall - 7 + (k % 2) * 2, c, tones[(k + 2) % 7]);
      else jar(p, x, y, z, 3.6, tall - 8, c, '#c62f28');
    }
}

// The steel trolley opposite the counter: pots, boards, a colander, the orange bag.
export function kitchenRack(T, p, {w, d, h}) {
  const steel = '#565d63', gap = (h - 20) / 3, level = k => 15 + k * gap;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.cyl(1.2, 1.2, h - 8, steel, sx * (w / 2 - 2), 8 + (h - 8) / 2, sz * (d / 2 - 2), 8);
    p.cyl(3, 3, 3, '#212121', sx * (w / 2 - 3), 3, sz * (d / 2 - 3), 10, 0, 0, Math.PI / 2);
  }
  for (let k = 0; k < 4; k++) {
    for (const s of [-1, 1]) {
      p.box(w - 3, 2.2, 1, '#78858e', 0, level(k), s * (d / 2 - 2));
      p.box(1, 2.2, d - 4, '#78858e', s * (w / 2 - 2), level(k), 0);
    }
    for (let j = 0; j < 14; j++) p.box(.8, .8, d - 4, '#8d989f', -w / 2 + 4 + j * (w - 8) / 13, level(k) + .6, 0);
  }
  const pot = (x, y, z, r, tall, c) => {
    p.cyl(r, r * .94, tall, c, x, y + tall / 2, z, 14);
    p.cyl(r * 1.04, r * 1.04, 1.2, '#b9bfc3', x, y + tall + .6, z, 14);
    p.cyl(1.6, 2, 2.4, '#222427', x, y + tall + 2.4, z, 8);
    for (const s of [-1, 1]) p.box(5, 1.6, 4, '#222427', x + s * (r + 2), y + tall - 3, z);
  };
  pot(-24, level(0) + 1, 0, 14, 17, '#aeb4b8');
  pot(18, level(0) + 1, 1, 12, 12, '#2c3036');
  pot(-22, level(1) + 1, 0, 11, 13, '#b4473a');
  for (let k = 0; k < 4; k++) p.cyl(11 - k * .4, 8 - k * .4, 2.6, k % 2 ? '#f1efe8' : '#c9d4d8', 19, level(1) + 2.5 + k * 3, 0, 14);
  p.box(26, 16, 24, '#e8e4da', -20, level(2) + 9, 1);                        // lidded tub
  p.box(28, 2.4, 26, '#7a9bb0', -20, level(2) + 18, 1);
  lump(T, p, 15, 10, 13, '#dfe3e2', 17, level(2) + 11, 0);                    // a filled bag
  // Top: a kitchen roll and a blue basin.
  p.cyl(6, 6, 26, '#f7f6f2', 28, level(3) + 14, 0, 14);
  p.cyl(17, 13, 8, '#2f5fa8', -14, level(3) + 5, 0, 16);
  // Front face: cutting boards, a green colander, the orange bag and a ladle, all hung.
  const face = -d / 2 + 1;
  p.box(20, 30, 1.8, '#b07a45', -29, level(2) - 22, face - .5);
  p.cyl(2.4, 2.4, 2, '#7d5430', -29, level(2) - 9, face - 1, 10, Math.PI / 2);
  p.box(15, 25, 1.6, '#d2a873', -8, level(2) - 19, face - .2, 0, 0, .06);
  p.cyl(10, 10, 3, '#8cc63f', 31, level(3) - 14, face - .5, 16, Math.PI / 2);
  p.cyl(6.5, 6.5, 3.4, '#6da52c', 31, level(3) - 14, face - .5, 14, Math.PI / 2);
  p.box(27, 30, 8, '#e8641f', 22, level(1) - 22, face);
  for (const s of [-1, 1]) p.box(1.4, 16, 1.2, '#c8521a', 22 + s * 7, level(1) + .5, face - 1, 0, 0, s * .2);
  p.cyl(.8, .8, 22, '#aeb4b8', 4, level(3) - 12, face - 1, 8);
  lump(T, p, 4, 3, 2.4, '#aeb4b8', 4, level(3) - 24, face - 1.4);
}

// The red spring banner and diamond on the fridge (shapes only), magnets, and boxes on top.
export function fridgeFront(T, p, {w, d, h}) {
  const face = -d / 2 - 1;
  const x = w * .22, y = h * .72;
  for (const [dx, dy, rx, ry, a] of [[0, 17, 5, 4.5, .3], [-2, 8, 7, 2, -.5], [1.5, 1, 3.6, 5.5, .2],
    [-1, -8, 6.5, 2.2, .45], [1, -16, 4.5, 4, -.2]])                         // gold brush shapes, no characters
    p.add(new T.CircleGeometry(1, 14), '#e8b93c', x + dx, y + dy, face, 0, Math.PI, a, rx, ry, 1);
  p.box(24, 1.2, .4, '#e8b93c', x, y + 24, face + .1);
  p.box(24, 1.2, .4, '#e8b93c', x, y - 24, face + .1);
  p.box(19, 19, .8, '#c62828', -w * .24, h * .78, face + .3, 0, 0, Math.PI / 4);
  p.add(new T.CircleGeometry(5.5, 16), '#e8b93c', -w * .24, h * .78, face - .2, 0, Math.PI);
  for (const [mx, my, c] of [[-.38, .58, '#eee5d6'], [-.27, .55, '#546f89'], [-.1, .6, '#e0a13a'], [.37, .5, '#ebe5d8']])
    p.cyl(3, 3, 1.4, c, mx * w, my * h, face, 12, Math.PI / 2);
  p.box(w * .34, 16, d * .42, '#d9d2c1', -w * .2, h + 8, 0);
  p.box(w * .345, 2, d * .425, '#7d9a62', -w * .2, h + 11, 0);
  p.box(w * .26, 21, d * .36, '#c7a272', w * .24, h + 10.5, 3, 0, .12);
}

// Hanging tools on a rail against the tiles behind the worktop (above where cups and pans stand).
export function toolRail(T, p, {w, d, h}) {
  const z = d / 2 - 2.5, rail = h + 52;
  p.cyl(.9, .9, w - 6, '#c4cacd', 0, rail, z, 8, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) p.box(1.6, 1.6, 3.6, '#8a9095', s * (w / 2 - 4), rail, z + 1.4);
  const shaft = (x, len, c) => p.cyl(.7, .7, len, c, x, rail - len / 2, z - .6, 8);
  shaft(-w * .36, 19, '#aeb4b8');                                             // ladle
  lump(T, p, 4.4, 3.4, 2.2, '#aeb4b8', -w * .36, rail - 21, z - .8);
  shaft(-w * .18, 17, '#5b3b25');                                             // turner
  p.box(6.5, 8, .8, '#5b3b25', -w * .18, rail - 20, z - .6);
  shaft(0, 14, '#aeb4b8');                                                    // strainer
  p.add(new T.TorusGeometry(5.4, .7, 5, 16), '#aeb4b8', 0, rail - 19, z - .6);
  p.cyl(4.6, 3, 1.6, '#c9cfd2', 0, rail - 19, z - .2, 14, Math.PI / 2);
  shaft(w * .18, 7, '#222427');                                               // small pan
  p.cyl(7.5, 7, 2.4, '#26282c', w * .18, rail - 14, z - .6, 16, Math.PI / 2);
  p.box(8, 14, 1, '#d85f4c', w * .36, rail - 9, z - .6);                      // cloth
}

// The draining shelf over the sink: plates on edge, two cups and a bottle of washing liquid.
export function drainShelf(T, p, {w, d, h}) {
  const z = d / 2 - 7, y = h + 46;
  p.box(w * .8, 1, 12, '#8d969b', 0, y, z);
  p.box(w * .8, 1, 1, '#c4cacd', 0, y + 7, z - 6);
  for (let k = 0; k <= 8; k++) p.box(.6, 7, .6, '#c4cacd', -w * .4 + k * w * .1, y + 3.5, z - 6);
  for (const s of [-1, 1]) p.box(1.4, 1.4, 13, '#8a9095', s * w * .38, y - 1, z + .5);
  for (let k = 0; k < 4; k++)
    p.cyl(6.5, 6.5, 1.1, k % 2 ? '#eef1f0' : '#dfe8ee', -w * .3 + k * 4.4, y + 8.2, z, 16, 0, 0, Math.PI / 2 - .12);
  for (const [x, c] of [[w * .06, '#e9e2cf'], [w * .17, '#7f9bb5']]) p.cyl(3.6, 3, 8, c, x, y + 4.5, z, 12);
  bottle(p, w * .31, y + .5, z, 3.2, 10, '#8fbf6a', '#f2f2ef');
}

/* ---------- 和室 and bedroom ---------- */

// A quilt thrown back over the foot of the mattress, with its folds.
export function rumpledQuilt(T, p, {w, d, h}) {
  const geo = new T.BoxGeometry(w * .9, 4.5, d * .42, 14, 1, 12), at = geo.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), z = at.getZ(i), y = at.getY(i);
    const fold = 2.3 * Math.sin(x * .13 + z * .09) + 1.6 * Math.sin(z * .24 - x * .05);
    const edge = Math.max(0, Math.abs(x) / (w * .45) - .8) * 14;              // the sides sag
    at.setY(i, y + (y > 0 ? Math.max(0, fold + 2) : 0) - edge * (y > 0 ? 1 : .3));
  }
  geo.computeVertexNormals();
  p.add(geo, '#8f949c', -w * .02, h + 3, d * .24, 0, .05);
  p.cyl(3.2, 3.2, w * .86, '#c7c3b4', -w * .02, h + 3.6, d * .035, 10, 0, .05, Math.PI / 2);   // rolled edge
}

// Bedding and soft bags kept in the far corner of the platform (x, z = that corner).
export function cornerPile(T, p, x, y, z) {
  p.box(40, 7, 30, '#d9d3c4', x + 23, y + 3.5, z + 19);
  p.box(37, 6, 28, '#7f8ba0', x + 23, y + 10, z + 19, 0, .06);
  p.box(35, 6, 27, '#c9b9a4', x + 22, y + 16, z + 19, 0, -.08);
  lump(T, p, 15, 6, 14, '#6d5f58', x + 22, y + 18.5, z + 19, .3);
  lump(T, p, 17, 12, 15, '#3f4858', x + 20, y + 10.5, z + 52, .5);
  lump(T, p, 11, 9, 12, '#a8483f', x + 47, y + 8, z + 16, -.4);
}

// A round standing mirror, small bottles and a tissue box on the bay-window desk.
export function dressingThings(T, p, {w, d, h}) {
  const x = w / 2 - 60, z = -d / 2 + 13;          // the front corner the lamp leaves free
  p.cyl(6, 6.5, 1.4, '#c4cacd', x, h + .7, z, 16);
  p.cyl(.8, .8, 13, '#c4cacd', x, h + 7, z, 8);
  p.add(new T.TorusGeometry(10, 1.1, 6, 24), '#c4cacd', x, h + 23, z);
  p.add(new T.CircleGeometry(9.4, 24), '#b9ccd6', x, h + 23, z - .4, 0, Math.PI);
  [['#e8e0d2', 3, 12], ['#b56a5a', 2.4, 9], ['#7f9bb5', 2.2, 14], ['#f2f2ef', 2.8, 7]].forEach(([c, r, tall], k) =>
    bottle(p, x + 17 + k * 7, h, z + (k % 2) * 4 - 2, r, tall - 4, c, '#3a3d42'));
  p.box(20, 7, 11, '#c3b0a0', x + 52, h + 3.5, z);
  lump(T, p, 4, 3, 3, '#f7f6f2', x + 52, h + 8, z);
}

/* ---------- back balcony ---------- */

// Three boards of washing things: detergent bottles with handles, spray bottles, boxes, a tub.
export function laundryShelf(T, p, {w, d, h}) {
  for (let k = 0; k < 3; k++) p.box(w, 2.5, d, '#a0522d', 0, k * h / 2, 0);
  for (const s of [-1, 1]) p.box(2, h, 2, '#333333', s * w * .45, h / 2, d / 2 - 1);
  const flask = (x, y, c, cap, tall = 22) => {
    p.box(12, tall - 7, 9, c, x, y + (tall - 7) / 2, -1);
    p.cyl(3.2, 6, 4, c, x - 2, y + tall - 5, -1, 10);
    p.cyl(2.2, 2.2, 3.4, cap, x - 2.6, y + tall - 1.4, -1, 8);
    p.add(new T.TorusGeometry(3.2, 1, 5, 10, Math.PI), c, x + 2.6, y + tall - 7, -1);
    p.box(8, 6, .5, '#eef1f0', x, y + tall * .34, -5.6);
  };
  const spray = (x, y, c) => {
    p.cyl(3.6, 4, 15, c, x, y + 7.5, 0, 10);
    p.cyl(1.4, 1.4, 4, '#f2f2ef', x, y + 17, 0, 8);
    p.box(7, 2.6, 2.4, '#3a3d42', x - 1.6, y + 20, 0);
    p.box(1, 4, 1, '#3a3d42', x - 3.2, y + 17.6, 0, 0, 0, -.4);
  };
  const low = 1.25, mid = h / 2 + 1.25, high = h + 1.25;
  flask(-w * .37, low, '#3b78c2', '#f2f2ef', 27);
  flask(-w * .22, low, '#f2f2ef', '#c94a36', 24);
  p.box(27, 17, d * .78, '#c7a272', w * .02, low + 8.5, 0);
  p.box(6, 17.2, d * .79, '#d8c59a', w * .02, low + 8.5, 0);
  p.box(30, 13, d * .8, '#dfe6e8', w * .32, low + 6.5, 0);
  p.box(32, 2.4, d * .84, '#5f8fb0', w * .32, low + 14, 0);
  spray(-w * .38, mid, '#6fae8a');
  spray(-w * .28, mid, '#e2e4e6');
  flask(-w * .1, mid, '#8b5fb0', '#f2f2ef');
  flask(w * .05, mid, '#e59a2f', '#3a3d42', 19);
  p.box(17, 23, 10, '#e9e4d6', w * .24, mid + 11.5, 1);                       // powder carton
  p.box(17.2, 7, 10.2, '#2f8f7a', w * .24, mid + 13, 1);
  for (let k = 0; k < 2; k++) p.cyl(4.2, 4.2, 10, '#f7f6f2', w * .39, mid + 5 + k * 10.4, 0, 10);
  flask(-w * .34, high, '#2f8f7a', '#f2f2ef', 21);
  p.box(24, 11, d * .75, '#8d9298', -w * .02, high + 5.5, 0);                 // tool case
  p.box(8, 1.6, 3, '#222427', -w * .02, high + 11.6, 0);
  bottle(p, w * .24, high, 0, 4, 13, '#d9dde0', '#3b78c2');
  lump(T, p, 9, 6, 8, '#c2cbd0', w * .38, high + 6, 0);
}

/* ---------- the hall ---------- */

// Red squares set as diamonds and two long calendar strips on the wall right of the kitchen door.
// Colours only: no figures, numbers or writing. x = wall centre, z = its face (plan, facing -y).
export function hallThings(T, p, x, z) {
  for (const [dx, y, s] of [[-4, 86, 17], [6, 58, 14]]) {
    p.box(s, s, .6, '#b3232a', x + dx, y, z - .4, 0, 0, Math.PI / 4);
    p.add(new T.CircleGeometry(s * .22, 10), '#d9a441', x + dx, y, z - .8, 0, Math.PI);
  }
  for (const [dx, y, w, edge] of [[-10, 150, 9, '#d97f8c'], [4, 146, 11, '#5f8f7a']]) {
    p.box(w + 2.4, 92, .4, edge, x + dx, y, z - .3);
    p.box(w, 88, .5, '#f1efe8', x + dx, y - 1, z - .6);
    p.box(w, 13, .6, '#c4a98a', x + dx, y + 32, z - .7);
    p.box(w, 11, .6, '#b98f7a', x + dx, y - 34, z - .7);
    p.box(w + 2.4, 3, 1, '#5d6b70', x + dx, y + 47, z - .5);
  }
}

// The second grey trolley by the dining desk: two trays, a black backpack and a pink bag.
export function greyTrolley(T, p, x, z) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    p.cyl(1, 1, 66, '#8d9296', x + sx * 20, 39, z + sz * 13, 6);
    p.cyl(3, 3, 2.6, '#26282c', x + sx * 19, 3, z + sz * 12, 8, 0, 0, Math.PI / 2);
  }
  for (const y of [16, 46]) {
    p.box(43, 1.6, 30, '#6f767b', x, y, z);
    for (const s of [-1, 1]) p.box(43, 6, 1, '#8d9296', x, y + 3, z + s * 14.5);
  }
  p.box(1.4, 1.4, 28, '#8d9296', x - 20.5, 72, z);
  p.box(24, 17, 20, '#d9d3c4', x - 6, 55.5, z);
  lump(T, p, 9, 9, 10, '#d9789a', x + 12, 24, z);
  lump(T, p, 15, 8, 12, '#202226', x + 1, 74, z, .4);
  p.add(new T.TorusGeometry(5, 1, 4, 10, Math.PI), '#202226', x + 1, 79, z);
}
