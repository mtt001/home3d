// Folding the wash: the cloth does not turn over through his fingers, and what he carries fades
// with him when he is called away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { houseStation } from './life_house.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const DT = 1 / 30, CELL = 0.5;

async function at(kind) {
  const { avatar, THREE: T } = await load();
  const station = houseStation('takein', M.furniture, nav, { x: 700, y: 300 });
  const leg = station.stops.findIndex((s) => s.kind === kind), stop = station.stops[leg];
  const life = { ...station, id: 'takein', choreography: true, weight: 1, leg, t: stop.at };
  const frame = { visible: true, dt: DT, x: stop.end.x, z: stop.end.y, yaw: stop.yaw };
  avatar.update({ ...frame, life });
  await new Promise((r) => setTimeout(r, 100));   // the chore code is fetched the first time
  return { avatar, T, stop, life, update: () => {
    avatar.update({ ...frame, life });
    avatar.root.parent.updateMatrixWorld(true);
  } };
}
const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };

test('folding: no finger has the cloth through it', { skip }, async (t) => {
  const { sculptedHands } = await import('../tools/hands_fixture.mjs');
  const { avatar, T, stop, life, update } = await at('fold');
  const hands = await sculptedHands(T, avatar.root), mesh = hands.mesh, skin = mesh.geometry.attributes.skinIndex;
  // The four fingers of each hand; the thumb and the palm pinch the hem.
  const finger = Array.from({ length: skin.count }, (_, i) => mesh.skeleton.bones[skin.getX(i)].name.match(/^fseg-([rl]-\d)/)?.[1]);
  const v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  let worst = 0, when = 0;
  for (let f = 0; f * DT < 12; f++) {
    life.t = stop.at + f * DT;
    update();
    hands.update(life, DT, f === 0);
    if (f % 3) continue;
    // Heights of the carried cloth over each half centimetre of floor.
    const grid = new Map();
    avatar.root.parent.traverse((m) => {
      if (!m.isMesh || !m.geometry.attributes.color || !/^wash-/.test(m.parent.parent?.name ?? '') || !shown(m)) return;
      const p = m.geometry.attributes.position, index = m.geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        a.fromBufferAttribute(p, index[i]).applyMatrix4(m.matrixWorld);
        b.fromBufferAttribute(p, index[i + 1]).applyMatrix4(m.matrixWorld);
        c.fromBufferAttribute(p, index[i + 2]).applyMatrix4(m.matrixWorld);
        const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        if (Math.abs(d) < 1e-6) continue;
        for (let gx = Math.floor(Math.min(a.x, b.x, c.x) / CELL); gx <= Math.max(a.x, b.x, c.x) / CELL; gx++) {
          for (let gz = Math.floor(Math.min(a.z, b.z, c.z) / CELL); gz <= Math.max(a.z, b.z, c.z) / CELL; gz++) {
            const x = (gx + 0.5) * CELL, z = (gz + 0.5) * CELL;
            const l = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d;
            const n = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d;
            if (l < -0.01 || n < -0.01 || l + n > 1.01) continue;
            const key = gx + ',' + gz;
            if (!grid.has(key)) grid.set(key, []);
            grid.get(key).push(l * a.y + n * b.y + (1 - l - n) * c.y);
          }
        }
      }
    });
    const near = {};
    for (let i = 0; i < finger.length; i++) {
      if (!finger[i]) continue;
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      const gx = Math.floor(v.x / CELL), gz = Math.floor(v.z / CELL), ys = grid.get(gx + ',' + gz);
      // Well inside the outline: at a hem the fingers close round the edge.
      if (!ys || ![[3, 0], [-3, 0], [0, 3], [0, -3]].every(([x, z]) => grid.has((gx + x) + ',' + (gz + z)))) continue;
      let off = Infinity;
      for (const y of ys) if (Math.abs(v.y - y) < Math.abs(off)) off = v.y - y;
      if (Math.abs(off) > 5) continue;
      const e = near[finger[i]] ??= { over: 0, under: 0 };
      e.over = Math.max(e.over, off);
      e.under = Math.max(e.under, -off);
    }
    for (const e of Object.values(near)) {
      const through = Math.min(e.over, e.under);
      if (through > worst) { worst = through; when = f * DT; }
    }
  }
  t.diagnostic('deepest a finger is crossed by the cloth ' + worst.toFixed(2) + ' cm at ' + when.toFixed(1) + ' s');
  assert.ok(worst <= 2, `a finger is ${worst.toFixed(1)} cm through the cloth at ${when.toFixed(1)} s`);
});

test('called away with the wash on his arm: it fades, it is not gone at once', { skip }, async () => {
  const { avatar, life, stop, update } = await at('unpeg');
  life.t = stop.at + 3.5;
  const carried = () => {
    const list = [];
    avatar.root.parent.traverse((m) => {
      if (m.isMesh && /^wash-/.test(m.parent.parent?.name ?? '') && m.parent.parent.parent.name === 'house-takein' && shown(m)) list.push(m);
    });
    return list;
  };
  const opacity = () => Math.max(0, ...carried().map((m) => m.material.transparent ? m.material.opacity : 1));
  life.weight = 1;
  update();
  assert.ok(carried().length > 0, 'something is on his arm');
  assert.equal(opacity(), 1);
  let last = 1;
  for (const weight of [0.8, 0.5, 0.2, 0.08]) {
    life.weight = weight;
    update();
    assert.ok(carried().length > 0 && opacity() < last, `at ${weight} it is still there, fainter (${opacity()})`);
    last = opacity();
  }
  life.weight = 1;
  update();
  assert.ok(carried().every((m) => !m.material.transparent && m.material.opacity === 1), 'solid again next time');
});
