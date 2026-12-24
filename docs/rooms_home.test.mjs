// The kitchen, 和室, bedroom and balcony things: inside their records, within budget,
// and clear of what the scenes put down or walk to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { station } from './owner_life.js';
import { applyKitchenPhoto } from './kitchen_photo.js';

const path = process.env.HOME3D_THREE_MODULE;
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
model.furniture = applyKitchenPhoto(model.furniture);          // as the page does
const IDS = ['廚房-7', '廚房-8', '廚房-12', '廚房-13', '廚房-14', '臥室1-2', '陽台-11'];
const tris = o => o.geometry.attributes.position.count / 3;
const record = id => model.furniture.find(i => i.id === id);

async function draw(id) {
  const T = await import(path), rooms = await import('./rooms_photo.js');
  const f = record(id), g = new T.Group();
  g.add(new T.Mesh(new T.BoxGeometry(2, 2, 2), new T.MeshLambertMaterial({ color: '#884422' })));
  assert.ok(rooms.refineRoomItem(T, g, f), id);
  return { T, f, mesh: g.children[0] };
}

test('each stays inside its record’s footprint, ten thousand triangles more at most', { skip: !path }, async () => {
  let total = 0;
  for (const id of IDS) {
    const { T, f, mesh } = await draw(id), b = new T.Box3().setFromObject(mesh, true);
    assert.ok(b.min.x >= -f.w / 2 - 2 && b.max.x <= f.w / 2 + 2, `${id} width ${b.min.x} ${b.max.x}`);
    assert.ok(b.min.z >= -f.d / 2 - 4 && b.max.z <= f.d / 2 + 2, `${id} depth ${b.min.z} ${b.max.z}`);
    total += tris(mesh);
  }
  // Before this the page drew these seven with about 900 triangles.
  assert.ok(total <= 10900, `triangles ${total}`);
});

test('on the two counter pieces the new things hang on the back wall, above anything he puts down', { skip: !path }, async () => {
  for (const id of ['廚房-7', '廚房-8']) {
    const { f, mesh } = await draw(id), at = mesh.geometry.getAttribute('position');
    let seen = 0;
    for (let i = 0; i < at.count; i++) {
      if (at.getY(i) <= f.h + 2) continue;                        // the cabinet and its worktop
      seen++;
      assert.ok(at.getZ(i) >= f.d / 2 - 14, `${id} reaches forward to ${at.getZ(i)}`);
      assert.ok(at.getY(i) >= f.h + 22, `${id} hangs down to ${at.getY(i)}`);
    }
    assert.ok(seen > 100);
  }
});

test('the pile in the 和室 corner is off the way to the bed and the lap table', () => {
  const nav = createNav(model, () => model.furniture), f = record('和室-3');
  const x0 = f.x - f.w / 2, y0 = f.y - f.d / 2;                   // the platform is not turned
  const inPile = p => p.x > x0 && p.x < x0 + 62 && p.y > y0 && p.y < y0 + 70;
  for (const id of ['bed', 'sleep', 'wake']) {
    const scene = station(id, model.furniture, nav, nav.spawn());
    if (!scene) continue;
    for (const p of [scene.end, ...(scene.stops ?? []).map(s => s.end)].filter(Boolean)) assert.ok(!inPile(p), id);
  }
  for (const other of ['和室-4', '和室-5']) {
    const o = record(other);
    assert.ok(o.x - o.w / 2 > x0 + 62 || o.y - o.d / 2 > y0 + 70, other);
  }
});
