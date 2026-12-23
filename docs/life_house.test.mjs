import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { houseStation, allowed, sweepFree, stopAt, vacuumBeat, ahead, mealOf, mealBeat, thingBeat } from './life_house.js';
import { houseLife, houseSound } from './life_house_fx.js';
import { choices } from './owner_wander.js';
import { DAILY, phoneBeat } from './life_daily.js';
import { createLife } from './owner_life.js';

const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const job = () => houseStation('vacuum', M.furniture, nav, { x: 700, y: 300 });

test('the vacuum comes off the balcony wall, sweeps open floor only, and goes back', () => {
  const s = job();
  assert.equal(s.stops[0].kind, 'take');
  assert.equal(s.stops.at(-1).kind, 'put');
  const sweeps = s.stops.filter((x) => x.kind === 'sweep');
  assert.ok(sweeps.length >= 4, 'living room and corridor');
  assert.ok(sweeps.some((x) => x.end.x > 600 && x.end.y < 380) && sweeps.some((x) => x.end.x < 487));
  for (const stop of sweeps) assert.ok(sweepFree(nav, stop.end, stop.yaw), JSON.stringify(stop.end));
  // Every walking point is free floor, and a dog in the fan rules the place out.
  for (const leg of [s, ...s.legs]) for (const p of leg.path) assert.ok(nav.free(p.x, p.y));
  assert.equal(sweepFree(nav, sweeps[0].end, sweeps[0].yaw, [ahead(sweeps[0].end, sweeps[0].yaw, 70)]), false);
});

test('never from 21:00 to 07:00', () => {
  for (const h of [21, 23, 0, 6.9]) assert.equal(allowed('vacuum', h), false, h);
  for (const h of [7, 12, 20.9]) assert.equal(allowed('vacuum', h), true, h);
  for (let h = 0; h < 24; h += 0.25) if (choices(h).some((c) => c.id === 'vacuum')) assert.ok(allowed('vacuum', h));
});

test('his hands are empty at both ends, and the head stays still while he walks', () => {
  const s = job();
  const at = (leg, t) => vacuumBeat({ ...s, leg, t: s.stops[leg].at + t });
  assert.equal(at(0, 0).held, 0);
  assert.equal(at(s.stops.length - 1, 3.4).held, 0);
  for (let i = 1; i < s.stops.length; i++) assert.equal(at(i, 0).sweep, 0);
  assert.equal(at(1, 4).sweep, 1);
  assert.equal(stopAt({ ...s, leg: 99, t: 999 }).i, s.stops.length - 1);
});

function home(run) {
  const original = [globalThis.window, globalThis.document];
  globalThis.window = { addEventListener() {} };
  globalThis.document = { createElement: () => ({ style: {} }) };
  try { run(); } finally { [globalThis.window, globalThis.document] = original; }
}

test('cancelling at any step leaves nothing under way; asked for at night it is refused', () => home(() => {
  let clock = Date.UTC(2026, 0, 1, 2);   // 10:00 in Taipei
  const life = createLife({ host: { append() {}, dataset: {} }, begin: () => job(), stop() {}, clock: () => clock });
  for (const seconds of [1, 6, 20, 40, 55]) {
    assert.ok(life.ask('vacuum'));
    for (let i = 0; i < seconds * 10; i++) life.tick(0.1, true, false);
    life.cancel();
    for (let i = 0; i < 30; i++) life.tick(0.1, true, false);
    assert.equal(life.scene, null);
    assert.equal(life.pose, null);
  }
  clock = Date.UTC(2026, 0, 1, 14);   // 22:00
  assert.equal(life.ask('vacuum'), false);
  clock = Date.UTC(2026, 0, 1, 12, 59);   // 20:59, then nine strikes while he is at it
  assert.ok(life.ask('vacuum'));
  for (let i = 0; i < 40; i++) life.tick(0.1, true, false);
  clock += 120000;
  for (let i = 0; i < 40; i++) life.tick(0.1, true, false);
  assert.equal(life.scene, null);
}));

test('瑪吉 plays at the head and 莎拉 goes away to sit; both are let go afterwards', () => {
  const moves = [], ended = [], poses = [{ id: '狗-1', x: 700, y: 200 }, { id: '狗-2', x: 800, y: 300 }];
  const mine = new Set();
  const brain = {
    poses, guiding: false, isPlaying: () => false, ownsMove: (t) => mine.has(t),
    playMove(id, p, speed, token) { mine.add(token); moves.push({ id, p }); return true; },
    playTrick() { const t = {}; mine.add(t); return t; }, playEnd: (t) => ended.push(t),
  };
  const sound = { motor() {}, stop() {} };
  const fx = houseLife({ sound });
  const s = job();
  for (let t = 0; t < 8; t += 0.1) fx.tick(0.1, { ...s, weight: 1, leg: 1, t: s.stops[1].at + t }, brain);
  const sara = moves.find((m) => m.id === '狗-2').p;
  for (const stop of s.stops.slice(1, -1)) assert.ok(Math.hypot(sara.x - stop.end.x, sara.y - stop.end.y) > 100);
  const maggie = moves.filter((m) => m.id === '狗-1');
  assert.ok(maggie.length > 4 && maggie.every((m) => Math.hypot(m.p.x - s.stops[1].end.x, m.p.y - s.stops[1].end.y) > 60));
  fx.tick(0.1, null, brain);
  assert.equal(ended.length, 2);
  assert.ok(ended.every(Boolean), 'never playEnd() with no token: that would end every game');
});

test('silent unless the sound setting is on', () => {
  let made = 0;
  class Audio { constructor() { made++; } }
  const off = { querySelector: () => null };
  houseSound({ AudioContext: Audio }, off).motor(true);
  assert.equal(made, 0);
});

test('each meal has three dishes and the same one never comes two days running', () => {
  const tools = new Set();
  for (const hour of [8, 12, 19]) {
    const seen = [];
    for (let day = 0; day < 9; day++) seen.push(mealOf(Date.UTC(2026, 0, 1 + day, hour - 8)));
    assert.equal(new Set(seen.map((m) => m.name)).size, 3, String(hour));
    for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i].name, seen[i - 1].name);
    seen.forEach((m) => tools.add(m.tool));
  }
  for (const tool of ['chopsticks', 'spoon', 'hand']) assert.ok(tools.has(tool));
});

test('the food goes down bite by bite, his hand reaches his lips, and ends free', () => {
  let last = 0, top = 0;
  for (let t = 0; t <= 39; t += 0.05) {
    const b = mealBeat(t);
    assert.ok(b.eaten >= last - 1e-9);
    last = b.eaten;
    top = Math.max(top, b.lift);
  }
  assert.equal(last, 1);
  assert.ok(top > 0.99);
  assert.equal(mealBeat(39).hands, 0);
  assert.equal(mealBeat(0).hands, 0);
});

test('after eating he takes the dishes to the sink, and is not sat down to the same meal again', () => home(() => {
  const clock = Date.UTC(2026, 0, 1, 0);   // 08:00 in Taipei
  const asked = [];
  const life = createLife({
    host: { append() {}, dataset: {} }, stop() {}, clock: () => clock,
    begin: (id) => { asked.push(id); return id === 'meal' ? { id } : houseStation(id, M.furniture, nav, { x: 768, y: 576 }); },
  });
  assert.ok(life.ask('meal'));
  for (let i = 0; i < 420; i++) life.tick(0.1, true, false);
  assert.deepEqual(asked, ['meal', 'clear']);
  assert.equal(life.scene, 'clear');
  for (let i = 0; i < 90; i++) life.tick(0.1, true, false);
  assert.notEqual(asked.filter((id) => id === 'meal').length, 2);
}));

test('the sink is reached from the dinner chair', () => {
  const s = houseStation('clear', M.furniture, nav, { x: 768, y: 576 });
  assert.equal(s.stops.length, 2);
  assert.ok(Math.hypot(s.stops[1].end.x - 314, s.stops[1].end.y - 638) < 70);
});

test('the phone rings, he takes it, talks with pauses and hangs up with empty hands', () => {
  assert.ok(phoneBeat(0.5).ringing && phoneBeat(0.5).up === 0);
  assert.equal(phoneBeat(6).up, 1);
  assert.ok(phoneBeat(6).talk > 0.9);
  assert.equal(phoneBeat(10).talk, 0);
  assert.equal(phoneBeat(DAILY.phone.lasts).up, 0);
  assert.equal(phoneBeat(DAILY.phone.lasts).talk, 0);
  let rings = 0, looked = 0;
  const fx = houseLife({ sound: { ring: () => rings++, motor() {}, stop() {} } });
  for (let t = 0; t < 30; t += 0.1) fx.tick(0.1, { id: 'phone', t, weight: 1, end: { x: 1, y: 1 } }, { lookUp: () => looked++ });
  assert.equal(rings, 3);
  assert.equal(looked, 3);
});

test('tidying: each thing goes from where it lies to where it lives, one at a time', () => {
  const s = houseStation('tidy', M.furniture, nav, { x: 768, y: 340 });
  assert.equal(s.stops.length, 6);
  for (const leg of [s, ...s.legs]) for (const p of leg.path) assert.ok(nav.free(p.x, p.y));
  for (const stop of s.stops) assert.ok(nav.free(stop.end.x, stop.end.y));
  for (let i = 0; i < 6; i++) {
    for (let t = 0; t <= 3; t += 0.25) {
      const pose = { ...s, leg: i, t: s.stops[i].at + t };
      assert.ok([0, 1, 2].filter((k) => thingBeat(pose, k).hands > 0).length <= 1);
    }
  }
  const end = { ...s, leg: 5, t: s.lasts };
  for (let k = 0; k < 3; k++) assert.deepEqual(thingBeat(end, k), { held: 0, home: true, hands: 0 });
});
