// Rooms matched to the photos: one mesh per piece, footprints unchanged, small budget, old geometry freed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const modulePath = process.env.HOME3D_THREE_MODULE;
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const tris = mesh => mesh.geometry.getAttribute('position').count / 3;
const load = async () => ({ T: await import(modulePath), rooms: await import('./rooms_photo.js') });

test('matched furniture stays inside its record and costs one mesh each', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  let total = 0;
  for (const id of rooms.ROOM_PHOTO_IDS) {
    const f = model.furniture.find(i => i.id === id), g = new T.Group();
    // Model records carry no category; the page assigns it. Ask the module which one it expects.
    const category = ['fan', 'futon', 'platform', 'laptray', 'curtain', 'toilet', 'suitcase', 'garmentrack', 'dehumid', 'dryrack', 'shoes']
      .find(c => rooms.makeRoomPhoto(T, g, { ...f, category: c }));
    assert.ok(category, id);
    assert.equal(g.children.length, 1, id);
    total += tris(g.children[0]);
    const b = new T.Box3().setFromObject(g), slack = 1.5;
    assert.ok(b.min.x >= -f.w / 2 - slack && b.max.x <= f.w / 2 + slack, `${id} width ${b.min.x} ${b.max.x}`);
    // The rail of a curtain and the lid of a thin record may reach a little past it.
    assert.ok(b.min.z >= -f.d / 2 - slack && b.max.z <= f.d / 2 + slack, `${id} depth ${b.min.z} ${b.max.z}`);
    assert.ok(b.min.y >= -1, `${id} floor ${b.min.y}`);
    if (category !== 'dryrack') assert.ok(b.max.y <= f.h + 26, `${id} height ${b.max.y}`);
  }
  assert.ok(total <= 25000, `triangles ${total}`);
});

test('a resized piece frees its old geometry, the same size reuses it, other items are left alone', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  const f = { ...model.furniture.find(i => i.id === '浴廁-2'), category: 'toilet' };
  const make = item => { const g = new T.Group(); assert.ok(rooms.makeRoomPhoto(T, g, item)); return g.children[0]; };
  const a = make(f), b = make({ ...f, x: f.x + 10 });
  assert.equal(a.geometry, b.geometry);
  assert.equal(a.material, b.material);
  let freed = 0;
  a.geometry.addEventListener('dispose', () => freed++);
  assert.notEqual(make({ ...f, w: f.w + 4 }).geometry, a.geometry);
  assert.equal(freed, 1);
  assert.equal(rooms.makeRoomPhoto(T, new T.Group(), { ...f, category: 'storebox' }), false);
  assert.equal(rooms.makeRoomPhoto(T, new T.Group(), { ...f, id: '客廳-4', category: 'lvtable' }), false);
});

test('fixed details: three draw calls, within the triangle budget', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  const grp = new T.Group();
  grp.add(rooms.floorMats(T, 400, 300));
  rooms.tvStanding(T, grp, { X0: -128, length: 256, top: 147, F: 7.5 });
  rooms.ledgePlants(T, grp, { length: 388, depth: 35, y: 116 });
  assert.equal(grp.children.length, 3);
  const total = grp.children.reduce((n, m) => n + tris(m), 0);
  assert.ok(total <= 9000, `triangles ${total}`);
  assert.equal(rooms.roomFloor('廚房', () => null), null);
});

test('the page draws through the module and leaves the approved kitchen alone', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const call of ['makeRoomPhoto(', 'roomFloor(', 'floorMats(', 'tvStanding(', 'ledgePlants(']) assert.ok(html.includes('roomsPhoto.' + call), call);
  assert.ok(!readFileSync(new URL('./rooms_photo.js', import.meta.url), 'utf8').includes("'廚房-"));
});
