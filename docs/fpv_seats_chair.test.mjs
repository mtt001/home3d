// A plain chair seats a person with their back to the drawn backrest (local -Z), at any angle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { seatPose } from './fpv_seats.js';
import { createNav } from './fpv_nav.js';
import { station } from './owner_life.js';
import { sofaSeats } from './dog_sofa.js';
import { findSeatPath } from './fpv_approach.js';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const chairs = ['客廳掃描-5', '客廳掃描-9'].map(id => model.furniture.find(i => i.id === id));
const local = (f, x, y) => {                     // plan offset -> the chair's own axes
  const c = Math.cos(f.angle), s = Math.sin(f.angle), dx = x - f.x, dy = y - f.y;
  return { x: c * dx + s * dy, z: -s * dx + c * dy };
};

test('both chairs, at several angles: the sitter faces away from the backrest and sits on the cushion', () => {
  for (const chair of chairs) for (const angle of [chair.angle, 0, Math.PI / 2, Math.PI, -2.2]) {
    const f = { ...chair, angle }, p = seatPose(f);
    const facing = local(f, f.x + Math.sin(p.yaw), f.y - Math.cos(p.yaw));
    assert.ok(facing.z > .99, `${f.id} ${angle}: faces the front, ${facing.z}`);
    const hip = local(f, p.x - 20 * Math.sin(p.yaw), p.y + 20 * Math.cos(p.yaw));
    assert.ok(Math.hypot(hip.x, hip.z) < .01, `${f.id} ${angle}: hips over the middle of the seat`);
    assert.equal(p.height, Math.min(46, f.h * .5) + 3);
    const dog = sofaSeats(f, model.version)[0];
    assert.equal(dog.height, p.height, 'a dog sits on the same cushion');
    assert.ok(local(f, dog.approach.x, dog.approach.y).z > 0, 'and hops up from the front');
  }
});

test('his dinner pose on the desk chair is where it was before the chair poses were put right', () => {
  const nav = createNav(model, () => model.furniture);
  const s = station('eat', model.furniture, nav, nav.spawn());
  // Recorded at 1200dfd, when owner_life.js turned the chair round itself.
  const was = { x: 725.3942616954322, y: 579.7432695423299, yaw: 2.981192653589793, height: 48.2, seatOffset: 8.200000000000003 };
  for (const [key, value] of Object.entries(was)) assert.ok(Math.abs(s.seat[key] - value) < 1e-9, `${key} ${s.seat[key]}`);
  assert.deepEqual(s.end, { x: 768, y: 576 });
  assert.equal(s.extra, 'dinner');
});

test('the walk to either chair still finds a way, ending in front of it or beside it, not behind the backrest', () => {
  const nav = createNav(model, () => model.furniture);
  for (const f of chairs) {
    const end = findSeatPath(nav, nav.spawn(), f, model).at(-1);
    assert.ok(end, f.id);
    assert.ok(local(f, end.x, end.y).z > -f.d / 2, `${f.id} ${local(f, end.x, end.y).z}`);
  }
});

test('he sits with his back to the backrest and is sent to the front of the chair', () => {
  const nav = createNav(model, () => model.furniture);
  for (const id of ['客廳-1', '客廳-3']) {   // both are drawn with the back at local -Z
    const f = model.furniture.find(f => f.id === id), p = seatPose(f);
    assert.ok(local(f, f.x + Math.sin(p.yaw), f.y - Math.cos(p.yaw)).z > .99, id);
    const end = findSeatPath(nav, { x: 640, y: 300 }, f, model).at(-1);
    assert.ok(local(f, end.x, end.y).z > f.d / 2, `${id} ${JSON.stringify(end)}`);
  }
});

test('a seat with gaps shut in by furniture is planned without searching the whole flat', () => {
  const real = createNav(model, () => model.furniture);
  let looked = 0;
  const nav = { ...real, free: (x, y) => { looked++; return real.free(x, y); } };
  const end = findSeatPath(nav, { x: 640, y: 300 }, model.furniture.find(f => f.id === '客廳掃描-9'), model).at(-1);
  assert.ok(end);
  assert.ok(looked < 60000, String(looked));
});
