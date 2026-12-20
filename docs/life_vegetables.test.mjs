import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { wokSlices } from './life_vegetables.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('wok falls back to the original dice without vertex buffer support', () => {
  assert.equal(wokSlices({}), null);
});

test('4C stir fry: closed, double-ended cuts share five geometries through toss and landing', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('cook', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw, life };
  const cuts = [];
  for (let frame = 0; frame <= 510; frame++) {
    life.t = frame / 60;
    avatar.update(opts);
    if (frame === 400) {
      for (let i = 0; i < 15; i++) cuts.push(avatar.root.getObjectByName('life-wok-' + i));
      assert.ok(cuts.every(m => m.isMesh && m.material.vertexColors && !m.children.length));
    }
    if (frame === 462) assert.ok(cuts.every(m => m.position.y > 4));
  }
  assert.ok(cuts.every(m => m.position.y < 3));
  const shapes = new Set(cuts.map(m => m.geometry));
  assert.equal(shapes.size, 5);
  const v = new T.Vector3();
  for (const geo of shapes) {
    const { position, normal, color } = geo.attributes;
    assert.equal(position.count, color.count);
    assert.ok(position.count <= 180 * 3);
    const edges = new Map(), tones = new Set();
    for (let i = 0; i < position.count; i++) {
      assert.ok(v.fromBufferAttribute(position, i).length() < 3.25);
      assert.ok(v.fromBufferAttribute(normal, i).length() > 0.99);
      tones.add(v.fromBufferAttribute(color, i).toArray().join());
      const key = j => v.fromBufferAttribute(position, j).toArray().map(x => Math.round(x * 1e4)).join();
      const a = key(i), b = key(i % 3 === 2 ? i - 2 : i + 1);
      const edge = a < b ? a + '/' + b : b + '/' + a;
      edges.set(edge, (edges.get(edge) || 0) + (a < b ? 1 : -1));
    }
    assert.ok(tones.size >= 2);
    assert.ok([...edges.values()].every(balance => balance === 0), 'no holes or flipped faces');
  }
});
