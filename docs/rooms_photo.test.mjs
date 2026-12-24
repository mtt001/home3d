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
    // Ask the module which category it expects for this id.
    const category = ['fan', 'futon', 'platform', 'laptray', 'curtain', 'toilet', 'suitcase', 'garmentrack', 'dehumid', 'dryrack', 'shoes']
      .find(c => rooms.makeRoomPhoto(T, g, { ...f, category: c }));
    assert.ok(category, id);
    // The 和室 mattress also carries its thrown-back quilt, put away when another quilt is out.
    assert.equal(g.children.length, id === '和室-4' ? 2 : 1, id);
    total += g.children.reduce((n, m) => n + tris(m), 0);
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
  assert.ok(total <= 12000, `triangles ${total}`);
  assert.equal(rooms.roomFloor('廚房', () => null), null);
});

test('pieces the page already draws become one mesh plus their details', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  let added = 0;
  for (const id of rooms.ROOM_REFINE_IDS) {
    const f = model.furniture.find(i => i.id === id);
    const item = category => {
      const g = new T.Group(), paint = new T.MeshLambertMaterial({ color: '#884422' });
      for (let i = 0; i < 3; i++) g.add(new T.Mesh(new T.BoxGeometry(4, 4, 4), paint));
      g.add(new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.MeshLambertMaterial({ transparent: true, opacity: .5 })));
      return [g, rooms.refineRoomItem(T, g, { ...f, category })];
    };
    const categories = ['workdesk', 'wallshelf', 'pegboard', 'painting', 'chair', 'wirerack', 'shoecab', 'storebox',
      'wallclock', 'mobilecab', 'dogstroller', 'hutch', 'sidetable', 'rack', 'heater', 'wallcab', 'basecab', 'sink',
      'pantry', 'fridge', 'studydesk', 'toolshelf'];
    let done;
    for (const c of categories) { const [g, ok] = item(c); if (ok) { done = g; break; } }
    assert.ok(done, id);
    // What hangs on an outside wall is one more mesh, so that it can go when the wall is seen through.
    const hangs = ['廚房-7', '廚房-8'].includes(id);
    assert.equal(done.children.length, hangs ? 3 : 2, `${id}: the see-through part stays, the rest is one mesh`);
    added += done.children.slice(1).reduce((n, m) => n + tris(m), 0) - 36;
  }
  // The shelf, board and rack are whole drawings in place of the page's blocks, counted in full here.
  assert.ok(added <= 36000, `added triangles ${added}`);
});

test('the page draws through the module', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  for (const call of ['makeRoomPhoto(', 'roomFloor(', 'floorMats(', 'tvStanding(', 'ledgePlants(', 'refineRoomItem(']) assert.ok(html.includes('roomsPhoto.' + call), call);
});

test('nothing of the matched pieces stands on the wall behind the sofa bed, where the couplet hangs', () => {
  for (const id of ['客廳掃描-5', '客廳掃描-9', '玄關-4', '陽台-6', '和室-1']) {
    const f = model.furniture.find(i => i.id === id), reach = Math.hypot(f.w, f.d) / 2 + 5;
    assert.ok(!(f.x + reach > 940 && f.y + reach > 218 && f.y - reach < 300), id);
  }
});

test('the two chairs replace the block chair and stay inside their footprint', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  for (const id of ['客廳掃描-5', '客廳掃描-9']) {
    const f = model.furniture.find(i => i.id === id), g = new T.Group();
    g.add(new T.Mesh(new T.BoxGeometry(f.w, 6, f.d), new T.MeshLambertMaterial({ color: '#884422' })));
    assert.ok(rooms.refineRoomItem(T, g, f));
    assert.equal(g.children.length, 1);
    const b = new T.Box3().setFromObject(g);
    assert.ok(b.min.x >= -f.w / 2 - 1.5 && b.max.x <= f.w / 2 + 1.5, `${id} width ${b.min.x} ${b.max.x}`);
    assert.ok(b.min.z >= -f.d / 2 - 1.5 && b.max.z <= f.d / 2 + 1.5, `${id} depth ${b.min.z} ${b.max.z}`);
    assert.ok(b.min.y >= -1 && b.max.y <= f.h + 3, `${id} height ${b.min.y} ${b.max.y}`);
  }
});

test('he can step into the desk chair from the side and sits at the posed height', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  for (const id of ['客廳掃描-5', '客廳掃描-9']) {
    const f = model.furniture.find(i => i.id === id), g = new T.Group(), seat = Math.min(46, f.h * .5);
    g.add(new T.Mesh(new T.BoxGeometry(f.w, 6, f.d), new T.MeshLambertMaterial({ color: '#884422' })));
    rooms.refineRoomItem(T, g, f);
    const p = g.children[0].geometry.getAttribute('position');
    let top = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (id === '客廳掃描-5' && z > 0) assert.ok(y <= seat + 4, `nothing stands over the front half: ${x} ${y} ${z}`);
      if (Math.abs(x) < f.w / 4 && Math.abs(z) < f.d / 4) top = Math.max(top, y);
    }
    assert.ok(Math.abs(top - (seat + 3)) < .5, `${id} seat top ${top} for ${seat}`);
  }
});

test('the study corner is drawn inside its records', { skip: !modulePath }, async () => {
  const { T, rooms } = await load();
  let total = 0;
  for (const id of ['書桌-2', '書桌-3', '玄關-2', '餐廳-4']) {
    const f = model.furniture.find(i => i.id === id), g = new T.Group();
    g.add(new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.MeshLambertMaterial({ color: '#884422' })));
    assert.ok(rooms.refineRoomItem(T, g, f), id);
    const b = new T.Box3().setFromObject(g.children[0], true);
    assert.ok(b.min.x >= -f.w / 2 - 1 && b.max.x <= f.w / 2 + 1, `${id} width ${b.min.x} ${b.max.x}`);
    assert.ok(b.min.z >= -f.d / 2 - 5 && b.max.z <= f.d / 2 + 1, `${id} depth ${b.min.z} ${b.max.z}`);
    total += tris(g.children[0]);
  }
  assert.ok(total <= 16000, `triangles ${total}`);
});
