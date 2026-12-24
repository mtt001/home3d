// Living Home P3: the wash on the back balcony, the bedding, and the lens at his meal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { houseStation, allowed, stopAt, HOUSE, whyNot } from './life_house.js';
import { direct } from './owner_life.js';
import { makeRoomPhoto } from './rooms_photo.js';
import { additions } from './life_story.js';
import { parse } from './nl_grammar.js';
import { load } from '../tools/motion_fixture.mjs';
import { handMeter, surface } from '../tools/hand_contact.mjs';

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

test('no washing goes out in the rain, it may come in; the bed is made any time', () => {
  assert.equal(allowed('takein', 10, true), true);
  for (const id of ['laundry', 'takein']) {
    assert.equal(allowed(id, 10, true), id === 'takein', id);
    assert.equal(allowed(id, 10, false), true, id);
    assert.equal(allowed(id, 23, false), false, id);
  }
  assert.equal(allowed('bed', 6.2, true), true);
  globalThis.__homeRain = () => true;
  assert.equal(allowed('laundry', 10), false);
  assert.match(whyNot('laundry'), /下雨/);
  assert.match(whyNot('vacuum'), /不吸地板/);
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

test('he is seen folding from ahead of him, and loading from one side', () => {
  for (const yaw of [0, 1.6, 3, -1.6]) for (const [kind, low, high] of [['fold', 0.1, 0.9], ['load', -0.8, 0.1]]) {
    const view = { dx: 0, dz: 100, y: 160, targetX: 0, targetY: 90, targetZ: 0 };
    const shot = direct(view, { x: 700, y: 300 }, [], { id: 'takein', t: 1, weight: 1, yaw, seat: {}, leg: 0, stops: [{ kind }] });
    const ahead = (shot.dx * Math.sin(yaw) - shot.dz * Math.cos(yaw)) / Math.hypot(shot.dx, shot.dz);
    assert.ok(ahead > low && ahead < high, `yaw ${yaw} ${kind} ${ahead.toFixed(2)}`);
  }
});

// The chore rig is fetched on first use: start one and let it arrive.
async function warm(avatar) {
  const s = station('bed');
  avatar.update({ x: s.end.x, z: s.end.y, yaw: s.yaw, visible: true, dt: 0.1, life: { ...s, leg: 0, t: 0, weight: 1, choreography: true } });
  await import('./life_chores_rig.js');
  await new Promise((done) => setTimeout(done, 100));
}

test('the chores on the real rig: hands on the thing, empty after a cancel', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  await warm(avatar);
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

// His hands are on the cloth: surface of the hand to surface of the cloth, on the posed figure.
test('both hands are within 3 cm of what they hold', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  await warm(avatar);
  const scene = avatar.root.parent;
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const meters = ['r', 'l'].map((side) => handMeter(T, avatar.root, side));
  const at = (s, leg, time) => {
    const stop = s.stops[leg];
    const opts = { x: stop.end.x, z: stop.end.y, yaw: stop.yaw, visible: true, dt: 0.1 };
    for (let i = 0; i < 6; i++) avatar.update({ ...opts, life: { ...s, leg, t: stop.at + time, weight: 1, choreography: true } });
    scene.updateMatrixWorld(true);
  };
  const cloth = (pick) => {
    const points = [];
    scene.traverse((o) => { if (o.isMesh && shown(o) && pick(o)) for (const p of surface(T, o, o.name === 'house-quilt' ? 1.4 : 0.8)) points.push(p); });
    return points;
  };
  const inside = (name, o) => { for (; o; o = o.parent) if (name.test(o.name)) return true; return false; };
  const held = (o) => inside(/^wash-\d/, o) && !inside(/^house-wash/, o);
  // [chore, stop, seconds there, what he holds]
  const moments = [['laundry', 0, 4.4, held], ['laundry', 1, 1.8, held], ['laundry', 2, 2.2, held], ['laundry', 3, 2.8, held],
    ['takein', 0, 1.3, held], ['takein', 1, 2.2, held], ['takein', 3, 2.6, held], ['takein', 3, 6.6, held]];
  for (const t of [2, 2.6, 3.1, 4, 5.5, 6, 7.5]) moments.push(['bed', 0, t, (o) => o.name === 'house-quilt']);
  for (const t of [2, 3, 4, 5, 6]) moments.push(['bed', 1, t, (o) => o.name === 'house-quilt']);
  const worst = [];
  for (const [id, leg, time, pick] of moments) {
    const s = station(id);
    at(s, leg, time);
    at(s, leg, time);
    const points = cloth(pick);
    assert.ok(points.length, `${id} ${leg} ${time}: nothing to hold`);
    const gaps = meters.map((meter) => { meter.pose(); return meter.measure(points).gap; });
    worst.push([id, leg, time, ...gaps.map((g) => +g.toFixed(1))]);
  }
  console.log(JSON.stringify(worst));
  for (const [id, leg, time, ...gaps] of worst) assert.ok(Math.max(...gaps) <= 3, `${id} ${leg} ${time}: ${gaps}`);
});

test('the quilt never goes into the mattress', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  await warm(avatar);
  const s = station('bed'), scene = avatar.root.parent, futon = model.furniture.find((f) => f.id === '和室-4');
  for (const [leg, stop] of s.stops.entries()) {
    for (let time = 0; time <= 10; time += 0.25) {
      avatar.update({ x: stop.end.x, z: stop.end.y, yaw: stop.yaw, visible: true, dt: 0.1,
        life: { ...s, leg, t: stop.at + time, weight: 1, choreography: true } });
      scene.updateMatrixWorld(true);
      const quilt = scene.getObjectByName('house-quilt'), position = quilt?.geometry.attributes.position;
      if (!quilt) continue;
      for (let i = 0; i < position.count; i++) assert.ok(position.getY(i) >= 0, `${leg} ${time}`);
      assert.ok(quilt.position.y >= futon.elev + futon.h);
    }
  }
});

test('the washing is thin cloth: each garment at most 4 cm front to back', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  await warm(avatar);
  const s = station('laundry'), stop = s.stops[1], scene = avatar.root.parent;
  avatar.update({ x: stop.end.x, z: stop.end.y, yaw: stop.yaw, visible: true, dt: 0.1,
    life: { ...s, leg: 1, t: stop.at + 2, weight: 1, choreography: true } });
  const line = scene.getObjectByName('house-wash');
  for (let n = 0; n < 3; n++) {
    const cloth = line.getObjectByName('wash-' + n).children[0].children[1];
    cloth.geometry.computeBoundingBox();
    const size = cloth.geometry.boundingBox.getSize(new T.Vector3());
    assert.ok(size.z <= 4, `wash-${n} is ${size.z.toFixed(1)} cm thick`);
  }
});

test('the clothes already on the pole are thin and clear the wash hung in front of them', { skip }, async () => {
  const { THREE: T } = await load();
  const rack = model.furniture.find((f) => f.id === '陽台-12'), g = new T.Group();
  assert.ok(makeRoomPhoto(T, g, rack));
  const box = new T.Box3().setFromObject(g);
  assert.ok(Math.max(-box.min.z, box.max.z) <= 13, `they reach ${box.max.z.toFixed(1)} cm out; the wash hangs at 15`);
});
