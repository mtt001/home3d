import {CORE} from '../../building_core.js';
import {FINISH} from '../../building_core_finish.js';
import {makeKit,buildMeshes,detailGroup,disposeGroup} from './detail_kit.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// Plan centimetres; every fitting is an estimate (推估). The gate leaves and posts
// belong to building_core.js (posts at x=-94, z=-1320 and -910, 210 high).
// This layer adds fixed fittings only. It never carries a street number or address.
export const GATE = Object.freeze({
  grade: CORE.entrance.grade, x: -94,
  posts: Object.freeze([-1320, -910]), postSize: 18, postHigh: 210,
  cap: {size: 26, high: 5}, light: {size: 12, high: 10},
  fence: {bar: 4, pitch: 14, high: 185, rail: 5, runs: Object.freeze([[-1500,-1334],[-896,-760]])},
  intercom: {plate: [5,34,16], y: 112, screen: [1.5,12,10], button: [2,5,5]},
  booth: {x0: -86, x1: -16, z0: -1012, z1: -942, plinth: 8, wall: 92, glass: 205, roofY: 210, roof: 8, overhang: 12, post: 5}
});

const P = FINISH.palette.gate;
const palette = {
  metal: {color: P.metal}, post: {color: P.post}, stone: {color: P.stone},
  wall: {color: P.wall}, glass: {color: P.glass, opacity: 0.25},
  roof: {color: P.roof}, lamp: {color: P.lamp, emissive: P.lampEmissive, emissiveIntensity: 1.2},
  screen: {color: P.screen, emissive: P.screenEmissive, emissiveIntensity: .5}
};

export function gateLayout() {
  const kit = makeKit(), G = GATE, y = G.grade, h = G.postSize / 2;
  // Gate posts: capped, with a small gate light on each.
  for (const z of G.posts) {
    kit.box('metal', G.x - G.cap.size / 2, G.x + G.cap.size / 2, y + G.postHigh, y + G.postHigh + G.cap.high, z - G.cap.size / 2, z + G.cap.size / 2);
    kit.box('lamp', G.x - G.light.size / 2, G.x + G.light.size / 2, y + G.postHigh + G.cap.high,
      y + G.postHigh + G.cap.high + G.light.high, z - G.light.size / 2, z + G.light.size / 2);
  }
  // Vertical-bar fence continuing the gate line on both sides.
  for (const [z0, z1] of G.fence.runs) {
    kit.box('metal', G.x - 2.5, G.x + 2.5, y + 25, y + 25 + G.fence.rail, z0, z1);
    kit.box('metal', G.x - 2.5, G.x + 2.5, y + G.fence.high - 30, y + G.fence.high - 30 + G.fence.rail, z0, z1);
    for (let z = z0 + G.fence.pitch / 2; z < z1; z += G.fence.pitch)
      kit.box('metal', G.x - G.fence.bar / 2, G.x + G.fence.bar / 2, y + 8, y + G.fence.high, z - G.fence.bar / 2, z + G.fence.bar / 2);
    for (const z of [z0 + 4, z1 - 4])
      kit.box('post', G.x - 5, G.x + 5, y, y + G.fence.high + 8, z - 5, z + 5);
  }
  // Intercom on the street face of the north post.
  const z = G.posts[0], [pt, pw, pd] = G.intercom.plate, iy = y + G.intercom.y, xs = G.x - h;
  kit.box('stone', xs - pt, xs, iy, iy + pw, z - pd / 2, z + pd / 2);
  kit.box('screen', xs - pt - G.intercom.screen[0], xs - pt, iy + 18, iy + 18 + G.intercom.screen[1], z - G.intercom.screen[2] / 2, z + G.intercom.screen[2] / 2);
  kit.box('lamp', xs - pt - G.intercom.button[0], xs - pt, iy + 6, iy + 6 + G.intercom.button[1], z - 2.5, z + 2.5);
  kit.box('metal', xs - pt - .8, xs - pt, iy + 28 + 0, iy + 29, z - 6, z + 6);

  // Guard post (崗亭): plinth, three solid lower panels, glazed upper part, glazed front, flat roof.
  const B = G.booth, p = B.post;
  kit.box('stone', B.x0, B.x1, y, y + B.plinth, B.z0, B.z1);
  for (const [x, zz] of [[B.x0, B.z0], [B.x1 - p, B.z0], [B.x0, B.z1 - p], [B.x1 - p, B.z1 - p]])
    kit.box('metal', x, x + p, y + B.plinth, y + B.glass, zz, zz + p);
  kit.box('wall', B.x0 + p, B.x1 - p, y + B.plinth, y + B.wall, B.z0, B.z0 + 3);   // north
  kit.box('wall', B.x0, B.x0 + 3, y + B.plinth, y + B.wall, B.z0 + p, B.z1 - p);   // west (street side)
  kit.box('wall', B.x0 + p, B.x1 - p, y + B.plinth, y + B.wall, B.z1 - 3, B.z1);   // south
  kit.box('glass', B.x0 + p, B.x1 - p, y + B.wall, y + B.glass, B.z0, B.z0 + 2);
  kit.box('glass', B.x0, B.x0 + 2, y + B.wall, y + B.glass, B.z0 + p, B.z1 - p);
  kit.box('glass', B.x0 + p, B.x1 - p, y + B.wall, y + B.glass, B.z1 - 2, B.z1);
  kit.box('glass', B.x1 - 2, B.x1, y + B.plinth + 30, y + B.glass, B.z0 + p, B.z1 - p);
  kit.box('stone', B.x1 - 18, B.x1 - 4, y + B.plinth + 78, y + B.plinth + 82, B.z0 + p, B.z1 - p); // sill shelf
  kit.box('roof', B.x0 - B.overhang, B.x1 + B.overhang, y + B.roofY, y + B.roofY + B.roof, B.z0 - B.overhang, B.z1 + B.overhang);
  kit.box('lamp', B.x0 + 15, B.x1 - 15, y + B.roofY - 3, y + B.roofY, B.z0 + 15, B.z1 - 15);
  kit.box('screen', B.x0 + 20, B.x0 + 24, y + B.plinth + 80, y + B.plinth + 100, B.z0 + 22, B.z0 + 46);
  return {items: kit.items, blobs: kit.blobs};
}

export function gateLayer() {
  return {
    id: 'home-gate', minDist: 0, maxDist: 60,
    region: ({transform: t}) => {
      const a = t.planToWorld(-160, -1620), b = t.planToWorld(120, -740);
      return [{key: 'gate', bounds: [a[0], a[1], b[0], b[1]]}];
    },
    build(context) {
      const {THREE: T, transform: t} = context;
      const group = detailGroup(T, t), layout = gateLayout();
      const made = buildMeshes(T, group, layout, palette);
      // Evening: lamp heads glow, with a soft pool on the ground (shared sky draws).
      for (const m of made) if (m.name === 'detail lamp') duskEmissive(m, m.material, m.material.emissiveIntensity, 3);
      const lamps = layout.items.filter(i => i.finish === 'lamp' && i.s[0] > 6)
        .map(i => planLamp(t, i.c[0], i.c[1] + i.s[1] / 2, i.c[2], GATE.grade, 1.8));
      group.userData.lamps = lamps;
      group.userData.unregisterLamps = registerLamps(context, lamps);
      return group;
    },
    dispose(group) { group.userData.unregisterLamps?.(); disposeGroup(group); }
  };
}
