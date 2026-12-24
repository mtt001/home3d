// The cushion, magazine and cup that tidying picks up lie clear of everything else on the coffee table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { station } from './owner_life.js';

const path = process.env.HOME3D_THREE_MODULE;
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
// Half sizes in plan cm of the loose things life_house_rig.js draws: x from, x to, y from, y to.
const SIZE = { cushion: [-17, 17, -15, 15], magazine: [-10, 10, -13.5, 13.5], cup: [-3.6, 7.4, -3.6, 3.6] };

test('nothing on the coffee table is under or against the things he tidies away', { skip: !path }, async () => {
  const T = await import(path);
  const { makeLivingTable } = await import('./living_table.js');
  const f = model.furniture.find(i => i.id === '客廳-4');
  const table = new T.Group();
  const paint = new Proxy({}, { get: () => () => {} });   // the wood texture is not under test
  globalThis.document = { createElement: () => ({ getContext: () => paint }) };
  try { makeLivingTable(T, table, f.w, f.d, f.h); } finally { delete globalThis.document; }
  table.position.set(f.x, 0, f.y);
  table.rotation.y = -f.angle;
  table.updateMatrixWorld(true);
  const onTop = table.children.map(m => new T.Box3().setFromObject(m, true))
    .filter(b => b.min.y >= f.h - .1);
  assert.ok(onTop.length > 20);
  const nav = createNav(model, () => model.furniture);
  const scene = station('tidy', model.furniture, nav, nav.spawn());
  const stops = scene.stops ?? scene.path?.stops ?? [];
  const loose = stops.filter(s => s.kind === 'pick').map(s => ({ name: s.thing, from: s.lies }));
  for (const [name, [x0, x1, y0, y1]] of Object.entries(SIZE)) {
    const from = loose.find(t => t.name === name)?.from;
    assert.ok(from, name);
    for (const b of onTop) assert.ok(
      b.max.x < from.x + x0 || b.min.x > from.x + x1 || b.max.z < from.y + y0 || b.min.z > from.y + y1,
      `${name} against something at ${b.getCenter(new T.Vector3()).toArray().map(Math.round)}`);
  }
});
