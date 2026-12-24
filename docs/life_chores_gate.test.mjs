// The gate's findings on the chores: a stopped quilt comes down, nothing stays where its furniture was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { houseStation, allowed, whyNot } from './life_house.js';
import { parse } from './nl_grammar.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const station = (id, items = model.furniture) => houseStation(id, items, createNav(model, () => items), { x: 700, y: 300 });
const moved = (id, dx, dy) => model.furniture.map((f) => f.id === id ? { ...f, x: f.x + dx, y: f.y + dy } : f);

async function set() {
  const { avatar, THREE: T } = await load();
  const run = (s, leg, t, weight = 1) => {
    const p = s.stops[leg];
    avatar.update({ x: p.end.x, z: p.end.y, yaw: p.yaw, visible: true, dt: 1 / 60,
      life: weight ? { ...s, leg, t: p.at + t, weight, choreography: true } : null });
  };
  const bed = station('bed');
  run(bed, 0, 0);
  await import('./life_chores_rig.js');
  await new Promise((r) => setTimeout(r, 100));
  return { avatar, T, run, bed, scene: avatar.root.parent };
}
const top = (quilt) => {
  const p = quilt.geometry.attributes.position;
  let high = -9;
  for (let i = 0; i < p.count; i++) high = Math.max(high, p.getY(i));
  return high;
};

test('stopped at any moment, the quilt comes down flat', { skip }, async () => {
  const { run, bed, scene } = await set();
  for (const [leg, t] of [[0, 2.5], [0, 3.3], [0, 6.2], [1, 3]]) {
    run(bed, leg, t);
    const quilt = scene.getObjectByName('house-quilt');
    // Faded out, and also dropped at once.
    for (let k = 1; k >= 0; k -= 1 / 20) run(bed, leg, t, Math.max(1e-6, k));
    for (let i = 0; i < 3; i++) run(bed, leg, t, 0);
    assert.ok(top(quilt) < 8, `faded at ${leg}/${t}: ${top(quilt).toFixed(1)}`);
    run(bed, leg, t);
    for (let i = 0; i < 3; i++) run(bed, leg, t, 0);
    assert.ok(top(quilt) < 8, `dropped at ${leg}/${t}: ${top(quilt).toFixed(1)}`);
  }
});

test('the quilt, the rod and the wash follow their furniture', { skip }, async () => {
  const { run, bed, scene } = await set();
  run(bed, 0, 2);
  const before = scene.getObjectByName('house-quilt').position.clone();
  run(station('bed', moved('和室-4', -10, 10)), 0, 2);
  const by = scene.getObjectByName('house-quilt').position.clone().sub(before);
  assert.deepEqual([Math.round(by.x), Math.round(by.z)], [-10, 10]);
  run(station('laundry'), 1, 5);
  const line = scene.getObjectByName('house-wash');
  const rods = () => line.children.filter((c) => c.geometry?.type === 'CylinderGeometry');
  const first = rods().map((c) => c.position.z);
  run(station('laundry', moved('陽台-12', 0, 20)), 1, 5);
  assert.equal(rods().length, first.length);
  rods().forEach((c, i) => assert.ok(Math.abs(c.position.z - first[i] - 20) < 3, `rod ${i} stayed`));
});

test('the washing is there before he sets out, and hides when the pole is moved or hidden', { skip }, async () => {
  const { T } = await set();
  const { washOnPole } = await import('./life_chores_rig.js');
  const scene = new T.Scene(), pole = new T.Group();
  pole.userData.id = '陽台-12';
  scene.add(pole);
  const check = washOnPole(T, scene, station('takein'));
  const line = scene.getObjectByName('house-wash');
  assert.equal([0, 1, 2].filter((n) => line.getObjectByName('wash-' + n).visible).length, 3);
  for (const [change, undo] of [[() => { pole.position.x = 30; }, () => { pole.position.x = 0; }],
    [() => { pole.visible = false; }, () => { pole.visible = true; }],
    [() => { pole.scale.y = 0.6; }, () => { pole.scale.y = 1; }]]) {
    change(); check(); assert.equal(line.visible, false);
    undo(); check(); assert.equal(line.visible, true);
  }
});

test('washing comes in while it rains, the early hour has its own words, and the other names work', () => {
  globalThis.__homeRain = () => true;
  assert.ok(allowed('takein', 16));
  assert.ok(!allowed('laundry', 10));
  globalThis.__homeRain = undefined;
  assert.match(whyNot('takein', 5), /天還沒亮/);
  assert.match(whyNot('laundry', 19), /太晚了/);
  for (const [words, id] of [['疊被子', 'bed'], ['把被子摺好', 'bed'], ['衣服收進來', 'takein'], ['衣服晾一下', 'laundry']])
    assert.match(JSON.stringify(parse(words)), new RegExp('"' + id + '"'), words);
});
