// Owner 2026-12-21: 「廚房冰箱開門方向錯誤，周邊櫃子擋住冰箱」 — checked against the kitchen photos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyKitchenPhoto } from './kitchen_photo.js';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const items = applyKitchenPhoto(structuredClone(model.furniture));
const byId = id => items.find(i => i.id === id);
const extent = f => {
  const turned = Math.abs(Math.sin(f.angle || 0)) > 0.5, w = turned ? f.d : f.w, d = turned ? f.w : f.d;
  return { x0: f.x - w / 2, x1: f.x + w / 2, y0: f.y - d / 2, y1: f.y + d / 2 };
};
const kitchen = model.rooms.find(r => r.name === '廚房').points;
const west = Math.min(...kitchen.map(p => p[0])), south = Math.max(...kitchen.map(p => p[1]));

test('fridge faces the aisle with its back to the party wall, right after the counter', () => {
  const fridge = byId('廚房-14'), box = extent(fridge), counterEnd = extent(byId('廚房-9')).x1;
  assert.equal(fridge.angle, 0, 'doors face north like the cabinets (front = -z)');
  assert.ok(Math.abs(box.y1 - south) <= 2, 'back against the party wall');
  assert.ok(box.x0 >= counterEnd && box.x0 - counterEnd <= 3, 'beside the counter end');
  // Nothing stands in the 60 cm in front of the doors.
  const front = { x0: box.x0, x1: box.x1, y0: box.y0 - 60, y1: box.y0 };
  for (const f of items.filter(i => i.id !== '廚房-14' && (i.elev || 0) < 150 && i.visible !== false)) {
    const b = extent(f);
    const overlap = Math.min(b.x1, front.x1) - Math.max(b.x0, front.x0) > 1 && Math.min(b.y1, front.y1) - Math.max(b.y0, front.y0) > 1;
    assert.ok(!overlap, `${f.name} blocks the fridge doors`);
  }
});

test('counter run starts at the west wall and the coffee cabinet front sits past the fridge', () => {
  assert.ok(Math.abs(extent(byId('廚房-5')).x0 - west) <= 1, 'stove end meets the west wall');
  const fridge = extent(byId('廚房-14')), coffee = extent(byId('廚房-13'));
  assert.ok(coffee.x0 >= fridge.x1, 'coffee cabinet front does not overlap the fridge width');
  assert.ok(coffee.x0 - fridge.x1 <= 15, 'coffee cabinet front sits just past the fridge side');
});

test('edited layouts keep their own kitchen placement', () => {
  const moved = structuredClone(model.furniture).map(f => f.id === '廚房-14' ? { ...f, x: 300 } : f);
  applyKitchenPhoto(moved);
  assert.equal(moved.find(f => f.id === '廚房-14').x, 300);
});

test('coffee corner scenes: pour-over at 06:15, coffee at 06:30, the dogs’ bowls with their meals, all at the east counter', async () => {
  const { additions } = await import('./life_story.js');
  const { coffeeTargets, SPOT, spotBase, CORNER_ID } = await import('./kitchen_coffee.js');
  const row = (id) => additions.find((r) => r[1] === id);
  assert.equal(row('brew')[0], 6.25); assert.deepEqual(additions.filter((r) => r[1] === 'coffee').map((r) => r[0]), [5 + 40 / 60, 6.5], 'a quiet early cup, then the usual one'); assert.equal(row('bowls'), undefined, 'a meal starts at the counter from the feed rows, with no row of its own');
  assert.ok(byId(CORNER_ID));
  for (const id of ['brew', 'bowls']) for (let i = 0; i < 140; i++) {
    for (const hand of coffeeTargets(id, i / 10)) {
      assert.ok(hand.every(Number.isFinite));
      assert.ok(Math.hypot(hand[0], hand[1]) < 50 && hand[2] > 86, `${id} wrist stays reachable and above the worktop`);
    }
  }
  // Base-frame spots for an owner on the nominal stand line facing the cabinet (south).
  const c = byId(CORNER_ID), pose = { anchor: { x: c.x, y: c.y, angle: 0 }, end: { x: c.x, y: c.y - c.d / 2 - 15 }, yaw: Math.PI, height: c.h };
  const [x, , z] = spotBase(pose, 'grinder');
  assert.ok(Math.abs(x + SPOT.grinder[0]) < 1e-6 && Math.abs(-z - (SPOT.grinder[2] + 45)) < 1e-6, 'grinder sits on the owner left, ahead');
});
