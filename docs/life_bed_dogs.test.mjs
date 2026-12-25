import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { updateDogRuntime } from './dog_runtime.js';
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
  return { brain, bed, furniture, seat: life.seat, run, change: (next, at = 0) => { id = next; t = at; }, time: () => t, step: () => step };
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

test('they get down when he wakes', () => {
  const s = scene(14);
  s.run(30, p => up(p) === 2);
  s.run(2);
  s.change('wake');
  s.run(3.4);
  assert.equal(up(s.brain.poses), 2, 'not across his feet while he is still lying');
  s.run(4);
  assert.ok(offBed(s.brain.poses));
  assert.ok(s.step() < 14, `${s.step()}`);
});

for (const hour of [22.5, 2]) test(`asked for at ${hour}: he sits up, she gets down behind him, does it and comes back`, () => {
  const s = scene(Math.floor(hour));
  s.run(30, p => up(p) === 2);
  s.run(10);
  assert.ok(s.time() > 4, 'lying');
  const token = {}, sara = () => s.brain.poses.find(p => p.id === '狗-2');
  assert.ok(s.brain.playMove('狗-2', { x: 700, y: 300 }, 110, token), 'no refusal by the clock');
  let started = null;
  s.run(30, () => { if (started == null && sara().sofa !== 'sleep') started = s.time(); return !!token.arrived || !sara().sofa && Math.hypot(sara().x - 700, sara().y - 300) < 15; });
  assert.ok(started != null && started <= EDGE + 0.1, `she moved with him lying: ${started}`);
  assert.ok(!sara().sofa && Math.hypot(sara().x - 700, sara().y - 300) < 15, 'where she was asked to go');
  s.run(8);
  assert.ok(s.time() > 3, 'he lies down again while she is busy');
  s.brain.playEnd(token);
  s.run(90, p => up(p) === 2);
  assert.equal(up(s.brain.poses), 2, 'back to bed');
  s.run(10);
  assert.ok(s.time() > 4, 'and he is asleep again');
  assert.ok(s.step() < 14, `${s.step()}`);
});

test('once he is lying, a later dog keeps to its mat: never over him', () => {
  const s = scene();
  let t = 3;   // past waiting
  for (let i = 0; i < 900; i++) {
    t += 1 / 30;
    s.brain.setLivingRoom({ life: true, needs: true, hour: 23, owner: s.seat,
      ownerActivity: { ...s.seat, id: 'sleep', itemId: s.bed.id, t } });
    s.brain.update(1 / 30);
    assert.ok(s.brain.poses.every(p => p.elevation < 8), 'on the floor');
  }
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

for (const hour of [22.5, 2]) test(`「上沙發」 at ${hour} while he lies: he sits up, she gets up behind him, he lies down again`, () => {
  const s = scene(Math.floor(hour));
  s.change('sleep', 20);   // long asleep: they are on their mats
  s.run(20);
  assert.equal(up(s.brain.poses), 0);
  const job = s.brain.requestSofa('狗-2');
  assert.ok(job);
  let jumped = null;
  s.run(30, p => { if (jumped == null && p[1].elevation > 5) jumped = s.time(); return job.state !== 'running'; });
  assert.equal(job.state, 'done', job.reason);
  assert.ok(jumped != null && jumped <= EDGE + 0.1, `she jumped with him lying: ${jumped}`);
  const place = bedPlace(s.bed, 1), p = s.brain.poses[1];
  assert.ok(Math.hypot(p.x - place.seat.x, p.y - place.seat.y) < 0.1);
  s.run(15);
  assert.ok(s.time() > 4, 'asleep again');
  assert.ok(s.step() < 14, `${s.step()}`);
});

test('rebuilding unrelated furniture preserves sleeping support; hiding the bed releases it',()=>{
  const s=scene();
  s.run(90,ps=>up(ps)===2&&ps.every(p=>p.sofa==='sleep'));
  assert.equal(up(s.brain.poses),2);
  const before=s.brain.poses.map(p=>({...p}));
  const chair=s.furniture.find(f=>f.category==='chair'||f.category==='armchair');
  assert.ok(chair);chair.visible=false;
  const dogs=s.furniture.filter(f=>f.category==='dog');
  const refresh=()=>updateDogRuntime({},s.brain,dogs,dogs,s.furniture.filter(f=>f.category!=='dog'));
  assert.equal(refresh().brain,s.brain,'UI must retain the live brain');
  for(const p of s.brain.poses){
    const q=before.find(q=>q.id===p.id);
    assert.equal(p.elevation,q.elevation);
    assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<.01);
  }
  s.run(.1);
  assert.equal(up(s.brain.poses),2);
  s.bed.visible=false;refresh();
  assert.ok(s.brain.poses.every(p=>!p.sofa&&!(p.elevation>20)));
  s.run(.1);
  assert.ok(s.brain.poses.every(p=>!(p.elevation>20)));
});
