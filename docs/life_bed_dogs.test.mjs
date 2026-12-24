import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { bedPlace, heldAtEdge, EDGE } from './life_night.js';

const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
function scene(hour = 23) {
  const furniture = structuredClone(m.furniture), nav = createNav(m, () => furniture);
  const life = station('sleep', furniture, nav, nav.spawn());
  const brain = makeDogBrain(m, furniture);
  let t = 0, id = 'sleep';
  const set = () => brain.setLivingRoom({ life: true, needs: true, hour, owner: life.seat,
    ownerActivity: id && { ...life.seat, id, itemId: life.itemId, t } });
  const last = new Map();
  let step = 0;
  function run(seconds, until = () => false) {
    for (let i = 0; i < seconds * 30; i++) {
      t = id === 'sleep' ? heldAtEdge(t, 1 / 30) : t + 1 / 30;   // as owner_life does
      set();
      brain.update(1 / 30);
      for (const p of brain.poses) {
        const q = last.get(p.id);
        if (q) { const d = Math.hypot(p.x - q.x, p.y - q.y, p.elevation - q.elevation); step = Math.max(step, d); }
        last.set(p.id, { x: p.x, y: p.y, elevation: p.elevation });
      }
      if (until(brain.poses)) break;
    }
    return brain.poses;
  }
  const bed = furniture.find(f => f.id === life.itemId);
  return { brain, bed, seat: life.seat, run, change: next => { id = next; t = 0; }, time: () => t, step: () => step };
}
const up = poses => poses.filter(p => p.sofa === 'sleep' && p.elevation > 20).length;
const offBed = poses => poses.every(p => !p.sofa && p.elevation < 5);

test('he waits at the edge while both jump up behind him, and they stay (owner 12/22)', () => {
  const s = scene();
  let waited = 0;
  s.run(30, p => (waited += s.time() === EDGE ? 1 / 30 : 0, up(p) === 2));
  assert.equal(up(s.brain.poses), 2);
  assert.ok(s.time() < 2.3 && waited < 10, `he lay down first: ${s.time().toFixed(1)} s, waited ${waited.toFixed(1)} s`);
  for (const [i, p] of s.brain.poses.entries()) {
    const place = bedPlace(s.bed, i);
    assert.ok(Math.hypot(p.x - place.seat.x, p.y - place.seat.y) < 0.1);
    assert.ok(Math.abs(Math.atan2(Math.sin(p.heading - place.facing), Math.cos(p.heading - place.facing))) < 0.01);
    assert.equal(!!p.loaf, place.loaf);
  }
  s.run(120);
  assert.equal(up(s.brain.poses), 2);
  assert.ok(s.step() < 14, `largest single-frame move ${s.step().toFixed(1)} cm`);
});

test('dogs already on the sofa get down before he lies down', () => {
  const s = scene();
  s.change(null);
  s.run(150, p => up(p) === 2);
  s.change('sleep');
  s.run(2.5);
  assert.ok(offBed(s.brain.poses), JSON.stringify(s.brain.poses.map(p => [p.sofa, p.elevation])));
  s.run(30, p => up(p) === 2);
  assert.equal(up(s.brain.poses), 2);
});

test('they get down when he wakes; no command takes one over him', () => {
  const s = scene(14);
  s.run(30, p => up(p) === 2);
  const token = {};
  // Behind him while he lies there, the only way down is over him: it stays.
  assert.ok(!s.brain.playMove('狗-2', { x: 700, y: 300 }, 110, token));
  s.run(2);
  assert.equal(up(s.brain.poses), 2);
  s.change('wake');
  s.run(1.4);
  assert.ok(offBed(s.brain.poses));
  assert.ok(s.step() < 14, `${s.step()}`);
});

test('once he is lying, a late dog comes up by his feet or keeps to its mat, never over him', () => {
  // Both arrive after he has stopped waiting.
  const held = scene();
  let t = 3;
  for (let i = 0; i < 900; i++) {
    t += 1 / 30;
    held.brain.setLivingRoom({ life: true, needs: true, hour: 23, owner: held.seat,
      ownerActivity: { ...held.seat, id: 'sleep', itemId: held.bed.id, t } });
    held.brain.update(1 / 30);
  }
  const [a, b] = held.brain.poses;
  const feet = bedPlace(held.bed, 0, true).seat;
  assert.ok(Math.hypot(a.x - feet.x, a.y - feet.y) < 0.1, `${a.x},${a.y}`);
  assert.ok(b.elevation < 8, 'the other stays on the floor');
});

test('「上沙發」 while he sleeps sends a dog to its own place, not onto him', () => {
  const s = scene(14);
  s.run(1);
  const job = s.brain.requestSofa('狗-1');
  assert.ok(job);
  s.run(30, () => job.state !== 'running');
  assert.equal(job.state, 'done');
  const place = bedPlace(s.bed, 0), p = s.brain.poses[0];
  assert.ok(Math.hypot(p.x - place.seat.x, p.y - place.seat.y) < 0.1);
});
