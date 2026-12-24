// Living Home P3: the wash on the back balcony, the bedding, and the lens at his meal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { houseStation, allowed, stopAt, HOUSE } from './life_house.js';
import { direct } from './owner_life.js';
import { additions } from './life_story.js';
import { parse } from './nl_grammar.js';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const start = { x: 700, y: 300 };
const station = (id) => houseStation(id, model.furniture, nav, start);
const CHORES = ['laundry', 'takein', 'bed'];

test('each chore has a way there over open floor', () => {
  const kinds = { laundry: ['load', 'hang', 'hang', 'hang'], takein: ['unpeg', 'unpeg', 'unpeg', 'fold'], bed: ['shake', 'smooth'] };
  for (const id of CHORES) {
    const s = station(id);
    assert.ok(s, id);
    assert.deepEqual(s.stops.map((x) => x.kind), kinds[id]);
    for (const leg of [s, ...s.legs]) for (const p of leg.path) assert.ok(nav.free(p.x, p.y), id);
    assert.equal(s.lasts, HOUSE[id].lasts, id);
    assert.equal(stopAt({ ...s, leg: 99, t: 999 }).i, s.stops.length - 1);
  }
});

test('no washing out in the rain; the bed is made any time', () => {
  for (const id of ['laundry', 'takein']) {
    assert.equal(allowed(id, 10, true), false, id);
    assert.equal(allowed(id, 10, false), true, id);
    assert.equal(allowed(id, 23, false), false, id);
  }
  assert.equal(allowed('bed', 6.2, true), true);
  globalThis.__homeRain = () => true;
  assert.equal(allowed('laundry', 10), false);
  delete globalThis.__homeRain;
});

test('the day plan and the words know them', () => {
  const at = (id) => additions.find((row) => row[1] === id)[0];
  assert.ok(at('bed') > 6 && at('bed') < 6.25, 'after getting up');
  assert.ok(at('laundry') < at('takein'));
  for (const [words, id] of [['晾衣服', 'laundry'], ['洗衣服', 'laundry'], ['收衣服', 'takein'], ['摺衣服', 'takein'],
    ['整理床鋪', 'bed'], ['摺棉被', 'bed']]) assert.match(JSON.stringify(parse(words)), new RegExp('"' + id + '"'), words);
});

test('at his meal the lens is in front of him', () => {
  for (const yaw of [0, 1.6, 3, -1.6]) {
    const view = { dx: 0, dz: 100, y: 160, targetX: 0, targetY: 90, targetZ: 0 };
    for (const t of [1, 14, 26, 36]) {
      const shot = direct(view, { x: 700, y: 300 }, [], { id: 'eat', t, weight: 1, yaw, seat: {} });
      const forward = shot.dx * Math.sin(yaw) - shot.dz * Math.cos(yaw);
      assert.ok(forward > 0.5 * Math.hypot(shot.dx, shot.dz), `yaw ${yaw} t ${t}`);
    }
  }
});

test('the chores on the real rig: hands on the thing, empty after a cancel', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const scene = avatar.root.parent;
  const shown = (object) => { for (let o = object; o; o = o.parent) if (!o.visible) return false; return true; };
  const named = (pattern) => { const list = []; scene.traverse((o) => { if (pattern.test(o.name) && shown(o)) list.push(o); }); return list; };
  for (const id of CHORES) {
    const s = station(id);
    for (const [leg, stop] of s.stops.entries()) {
      for (let time = 0; time < (stop.kind === 'fold' ? 12 : 6); time += 0.5) {
        const opts = { x: stop.end.x, z: stop.end.y, yaw: stop.yaw, visible: true, dt: 0.1 };
        const life = { ...s, leg, t: stop.at + time, weight: 1, choreography: true };
        for (let i = 0; i < 4; i++) avatar.update({ ...opts, life });
        scene.updateMatrixWorld(true);
        for (const side of ['l', 'r']) assert.ok(Number.isFinite(bone('palm' + side).getWorldPosition(new T.Vector3()).x), id);
        // Cancelled here: nothing he carried stays in the air.
        avatar.update({ ...opts, life: null });
        scene.updateMatrixWorld(true);
        for (const thing of named(/^wash-\d/)) assert.equal(thing.parent.name, 'house-wash', `${id} ${leg} ${time}`);
      }
    }
  }
});
