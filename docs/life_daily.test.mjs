import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY, lasts, drinkBeat, phoneBeat, musicBeat, takeLeg, dailyStation, pathLength } from './life_daily.js';
import { createLife } from './owner_life.js';
import { createWander } from './owner_wander.js';
import { travelSpeed } from './life_transition.js';
import { parse } from './nl_grammar.js';

test('voice words start the everyday activities', () => {
  for (const [said, kind] of [['喝水', 'drink'], ['喝杯水', 'drink'], ['口渴了', 'drink'], ['倒杯水', 'drink'],
    ['接電話', 'phone'], ['聽音樂', 'music']]) assert.equal(parse(said).steps?.[0].kind, kind, said);
  assert.equal(parse('喝水休息').steps[0].kind, 'break');
  assert.equal(parse('澆水').steps[0].kind, 'balcony');
});

test('every activity ends with empty hands before the routine takes over', () => {
  const end = DAILY.drink.lasts;
  assert.equal(drinkBeat(end).hands, 0);
  assert.equal(drinkBeat(end).raise, 0);
  assert.equal(phoneBeat(DAILY.phone.lasts).up, 0);
  // Pouring and drinking never overlap, and the glass is full only after the pour.
  for (let t = 0; t <= end; t += 0.1) assert.ok(!(drinkBeat(t).tip > 0 && drinkBeat(t).raise > 0), 't=' + t);
  assert.ok(drinkBeat(1).water === 0 && drinkBeat(6).water > 0.9 && drinkBeat(end).water < 0.2);
  for (let t = 0; t < 3; t += 0.05) assert.ok(musicBeat(t).tap >= 0);
});

test('the glass is filled at the middle counter, facing it', () => {
  const nav = { free: () => true };
  const counter = { id: '廚房-7', x: 248, y: 653, w: 60, d: 60, h: 82, angle: 0 };
  const scene = dailyStation('drink', [counter], nav, { x: 248, y: 600 });
  assert.deepEqual([scene.end.x, scene.end.y], [248, 600]);
  assert.ok(Math.abs(Math.abs(scene.yaw) - Math.PI) < 1e-9);
  assert.equal(dailyStation('drink', [], nav, { x: 0, y: 0 }), null);
});

test('a few steps on the phone are queued once, at a stroll', () => {
  const scene = { path: [], legs: [{ at: 5, path: [{ x: 70, y: 0 }], end: { x: 70, y: 0 }, yaw: 1 }] };
  const pose = {};
  assert.equal(takeLeg(scene, pose, 4), false);
  assert.equal(takeLeg(scene, pose, 5), true);
  assert.equal(pose.yaw, 1);
  assert.equal(takeLeg(scene, pose, 30), false);
  assert.equal(travelSpeed(100, { x: 0, y: 0 }, scene.path, 0.1), 45);
  assert.ok(travelSpeed(100, { x: 0, y: 0 }, [{ x: 200, y: 0 }], 0.1) > 100);
  assert.equal(pathLength({ x: 0, y: 0 }, scene.path), 70);
});

test('another activity goes in front, then he takes up the one he was at; 停止 ends both', () => {
  const original = [globalThis.window, globalThis.document];
  globalThis.window = { addEventListener() {} };
  globalThis.document = { createElement: () => ({ style: {} }) };
  try {
    const life = createLife({ host: { append() {}, dataset: {} }, begin: (id) => ({ id }), stop() {}, clock: () => 0 });
    const run = (seconds) => { for (let i = 0; i < seconds * 10; i++) life.tick(0.1, true, false); };
    life.ask('music'); run(10);
    life.ask('drink'); run(2);
    assert.equal(life.scene, 'drink');
    run(lasts('drink') + 2);
    assert.equal(life.scene, 'music');
    life.ask('phone'); life.cancel(); run(lasts('phone') + 2);
    assert.equal(life.scene, null);
  } finally {
    [globalThis.window, globalThis.document] = original;
  }
});

test('after a workout he has a glass of water', () => {
  let busy = false;
  const wander = createWander({
    select: () => [6, 'read', '看書'], clock: () => Date.UTC(2026, 0, 1, 2), random: () => 0.99,
    run: { workout: { start: () => (busy = true), busy: () => busy, stop() {} } },
  });
  wander.begin();
  for (let i = 0; i < 40 && wander.item.id !== 'workout'; i++) wander.tick(1000, { ready: true, doing: true });
  assert.equal(wander.item.id, 'workout');
  wander.tick(1, { ready: true });
  busy = false;
  wander.tick(1, { ready: true });
  assert.equal(wander.item.id, 'drink');
});
