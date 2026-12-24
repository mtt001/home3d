import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { station, createLife, storyAt } from './owner_life.js';
import { createWander } from './owner_wander.js';
import { HOUSE, DISHES, dishOf } from './life_house.js';
import { DAILY } from './life_daily.js';

const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

// A missing name inside a pose threw on every frame and no test drew it (12/24).
test('4C: every everyday and house activity can be drawn on the real figure', { skip }, async () => {
  const { load } = await import('../tools/motion_fixture.mjs');
  const { avatar } = await load();
  const warm = station('bed', M.furniture, nav, nav.spawn());
  avatar.update({ visible: true, dt: .1, x: warm.end.x, z: warm.end.y, yaw: warm.yaw, life: { ...warm, leg: 0, t: 0, weight: 1, choreography: true } });
  await import('./life_chores_rig.js');
  await new Promise((done) => setTimeout(done, 100));
  const drawn = [];
  for (const id of new Set([...Object.keys(DAILY), ...Object.keys(HOUSE)])) {
    const spot = station(id, M.furniture, nav, { x: 700, y: 300 }) ?? station(id, M.furniture, nav, nav.spawn());
    if (!spot) continue;
    const lasts = spot.lasts ?? 30;
    for (let t = 0, leg = 0; t < lasts; t += 1 / 5) {
      while (spot.legs?.[leg] && t >= spot.legs[leg].at) leg++;
      const at = leg ? spot.legs[leg - 1] : spot, end = spot.seat ?? at.end;
      avatar.update({ visible: true, dt: 1 / 5, x: end.x, z: end.y, yaw: at.yaw, seated: !!spot.seat,
        seatOffset: spot.seat?.seatOffset, life: { ...spot, id, leg, t, weight: 1, choreography: true, origin: { x: 0, y: 0 } } });
    }
    avatar.root.updateMatrixWorld(true);
    avatar.root.traverse((o) => { if (o.isBone) assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${id} ${o.name}`); });
    avatar.update({ visible: true, dt: 1 / 5, x: 500, z: 300, yaw: 0, life: null });
    drawn.push(id);
  }
  for (const id of ['phone', 'drink', 'vacuum', 'tidy', 'laundry', 'takein', 'bed']) assert.ok(drawn.includes(id), `${id} drawn: ${drawn}`);
});

test('left alone he goes on after every house job, all day', (t) => {
  const page = globalThis.document, win = globalThis.window;
  globalThis.window = { addEventListener() {} };
  globalThis.document = { createElement: () => ({ style: {} }) };
  t.after(() => { globalThis.document = page; globalThis.window = win; });
  for (const start of [5, 82, 159]) {
    let now = Date.UTC(2026, 11, 22, 21), seed = start;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const job = () => ({ start() { this.left = 60; return true; }, busy() { return this.left-- > 0; }, stop() { this.left = 0; } });
    const wander = createWander({ select: storyAt, clock: () => now, random, run: { workout: job(), play: job(), taichi: job() } });
    const life = createLife({ host: { append() {}, dataset: {} }, select: storyAt, clock: () => now, wander,
      begin: (id) => ({ id, lasts: HOUSE[id]?.lasts }), stop() {} });
    let was = null, since = 0, jobs = 0;
    const done = new Set();
    for (let s = 0; s < 14 * 3600; s += .25) {
      now += 250;
      wander.tick(.25, { ready: !life.active, doing: !!life.active });
      life.tick(.25, true, false);
      if (life.scene !== was) { if (HOUSE[was]) { jobs++; done.add(was); } was = life.scene; since = s; }
      if (HOUSE[was]) assert.ok(s - since < (HOUSE[was].lasts ?? 60) + 90, `stuck in ${was} at ${(now / 36e5 + 8) % 24}`);
    }
    assert.ok(jobs > 0, 'a house job happened');
    for (const id of ['bed', 'laundry', 'takein']) assert.ok(done.has(id), `${id} came round (${[...done]})`);
  }
});

test('4C: 吃早餐, 吃麵 and 吃水果 can each be drawn on the real figure', { skip }, async () => {
  const { load } = await import('../tools/motion_fixture.mjs');
  const { avatar } = await load();
  const spot = station('eat', M.furniture, nav, nav.spawn());
  for (const id of Object.keys(DISHES)) for (const day of [0, 1]) {
    const menu = dishOf(id, Date.UTC(2026, 0, 1 + day, 4));
    for (let t = 0; t < 42; t += 1 / 5)
      avatar.update({ visible: true, dt: 1 / 5, x: spot.seat.x, z: spot.seat.y, yaw: spot.yaw, seated: true,
        seatOffset: spot.seat.seatOffset, life: { ...spot, id: 'eat', menu, t, weight: 1, choreography: true } });
    avatar.root.updateMatrixWorld(true);
    avatar.root.traverse((o) => { if (o.isBone) assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${menu.name} ${o.name}`); });
    avatar.update({ visible: true, dt: 1 / 5, x: 500, z: 300, yaw: 0, life: null });
  }
});
