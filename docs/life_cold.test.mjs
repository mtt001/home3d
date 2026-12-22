import { applyKitchenPhoto } from './kitchen_photo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test(
  '4C breakfast: door fades the cold shelf, keeps the milk lane clear and releases the light',
  { skip },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    applyKitchenPhoto(m.furniture);
    const nav = createNav(m, () => m.furniture);
    const life = { ...station('fridge', m.furniture, nav, nav.spawn()), weight: 1, choreography: true };
    const { avatar, THREE: T } = await load();
    const frame = { visible: true, x: life.end.x, z: life.end.y, yaw: life.yaw, dt: 1 / 60 };
    let previous = 0,
      peak = 0,
      step = 0;
    const matrix = new T.Matrix4(),
      bounds = new T.Box3();
    for (let i = 0; i <= 840; i++) {
      life.t = i / 60;
      avatar.update({ ...frame, life });
      const inside = avatar.root.getObjectByName('life-cold-shelf');
      const door = avatar.root.getObjectByName('life-fridge-door');
      const level = avatar.root.getObjectByName('life-milk-body').children[0].material.emissive.b;
      const wall = inside.parent.children.find(o => o.material?.emissiveMap).material;
      if (i === 0) {
        const { data, width } = wall.emissiveMap.image;
        const glow = (x, y) => data[4 * (x + (y - 85) * width)];
        assert.ok(glow(14, 134) > glow(14, 110) && glow(14, 134) > glow(1, 134));
        assert.equal(inside.children.length, 3);
        for (const batch of inside.children) {
          assert.ok(batch.isInstancedMesh && batch.count > 0 && batch.count <= batch.instanceMatrix.count);
          batch.geometry.computeBoundingBox();
          for (let j = 0; j < batch.count; j++) {
            batch.getMatrixAt(j, matrix);
            bounds.copy(batch.geometry.boundingBox).applyMatrix4(matrix);
            assert.ok(bounds.min.x >= 10.5 && bounds.max.x <= 37.5);
            assert.ok(bounds.min.z >= -42.5 && bounds.max.z <= -34);
            assert.ok(bounds.max.y < 98.5 || bounds.min.y > 133);
          }
        }
      }
      assert.equal(inside.visible, door.rotation.y > 0);
      if (!inside.visible) assert.equal(wall.emissive.b, 0);
      if (life.t === 6) assert.ok(wall.emissive.b > 0.4);
      if (!inside.visible || (life.t >= 4.4 && life.t <= 8.2)) assert.equal(level, 0);
      if (i === 150 || i === 580) assert.ok(level > 0.15);
      peak = Math.max(peak, level);
      step = Math.max(step, Math.abs(level - previous));
      previous = level;
    }
    console.log({ peak, step });
    assert.ok(peak > 0.15 && step < 0.04);
    avatar.update(frame);
    assert.equal(avatar.root.getObjectByName('life-cold-shelf').parent.parent.parent.visible, false);
  },
);

test('lifeCold=off restores the unstocked compartment', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeCold=off' };
    const cold = await import('./life_cold.js?plain');
    assert.equal(cold.stocked, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});
