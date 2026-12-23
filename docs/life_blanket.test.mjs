import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

test(
  'the quilt is out only for the night, covers his legs and is folded back when he wakes',
  { skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const { seat } = station('sleep', m.furniture, nav, nav.spawn());
    const { avatar, bone, THREE: T } = await load();
    const step = (life) => avatar.update({ visible: true, dt: 1 / 30, x: seat.x, z: seat.y, yaw: seat.yaw,
      seated: !!life, seatOffset: seat.seatOffset, life });
    for (let i = 1; i <= 240; i++) step({ id: 'sleep', t: i / 30, weight: 1 });
    const { root } = avatar;
    const quilt = root.getObjectByName('life-blanket');
    assert.ok(quilt.visible);
    assert.ok(quilt.geometry.index.count / 3 <= 800);
    root.updateMatrixWorld(true);
    const ray = new T.Raycaster();
    const over = (name) => {
      const p = bone(name).getWorldPosition(new T.Vector3());
      ray.set(new T.Vector3(p.x, 300, p.z), new T.Vector3(0, -1, 0));
      const hit = ray.intersectObject(quilt, false)[0];
      return hit && hit.point.y - p.y;
    };
    for (const name of ['hips', 'lowerlegl', 'lowerlegr', 'footl', 'footr'])
      assert.ok(over(name) > 2, `${name} under the quilt: ${over(name)}`);
    assert.equal(over('head'), undefined, 'his head stays out');
    const chest = () => {
      quilt.geometry.computeBoundingBox();
      return quilt.geometry.boundingBox.min.x; // towards the pillow is -x in the seated frame
    };
    const drawn = chest();
    for (let i = 0; i <= 45; i++) step({ id: 'wake', t: i / 30, weight: 1 });
    assert.ok(chest() - drawn > 90, 'folded back to the foot of the bed');
    step(null);
    assert.equal(quilt.visible, false);
    step({ id: 'tv', t: 3, weight: 1 });
    assert.equal(quilt.visible, false);
    assert.equal(root.getObjectByName('life-slippers').visible, false);
  },
);
