import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C supper: the centre slice transfers once at full size and alternates on the second bite', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const p = life.seat;
  const opts = { visible: true, dt: 1 / 60, x: p.x, z: p.y, yaw: life.yaw, seated: true, seatOffset: p.seatOffset, life };
  let first, last, count = 0;
  const spot = new T.Vector3(), delta = new T.Vector3();
  for (let frame = 0; frame <= 580; frame++) {
    life.t = frame / 60;
    avatar.update(opts);
    const centre = avatar.root.getObjectByName('life-supper-centre');
    const food = avatar.root.getObjectByName('life-bite');
    assert.ok(!centre.visible || !food.visible);
    if (frame === 150 || frame === 426) {
      assert.ok(centre.visible);
      last = centre.geometry;
      if (first) assert.notEqual(last, first);
      else first = last;
      const rice = centre.parent;
      assert.equal(new Set(rice.children.map(m => m.geometry)).size, 5);
      assert.equal(rice.children.length, 8);
    }
    if (frame === 157 || frame === 433) centre.getWorldPosition(spot);
    if (frame === 158 || frame === 434) {
      assert.ok(food.visible && food.geometry === last);
      assert.equal(food.scale.x, centre.scale.x);
      assert.ok(food.getWorldPosition(delta).distanceTo(spot) < 0.1);
      count++;
    }
    if (frame === 216 || frame === 492) {
      assert.ok(food.visible && !centre.visible);
      assert.ok(centre.parent.worldToLocal(food.getWorldPosition(delta)).y > 14);
    }
  }
  assert.equal(count, 2);
});
