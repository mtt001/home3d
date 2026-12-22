// Counter work (12/22): he looks down at what his hands do, not level at the wall behind the counter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { applyKitchenPhoto } from './kitchen_photo.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const items = applyKitchenPhoto(structuredClone(model.furniture));
const nav = createNav(model, () => items);

test('real 4C counter work: the face tips down toward the bowls, the filter and the plate', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const root = avatar.root, head = bone('head');
  const turn = () => root.getWorldQuaternion(new T.Quaternion()).invert().multiply(head.getWorldQuaternion(new T.Quaternion()));
  avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 0.1 });
  root.updateMatrixWorld(true);
  const rest = turn().invert();
  for (const id of ['bowls', 'brew', 'wash']) {
    const spot = station(id, items, nav, nav.spawn());
    const opts = { x: spot.end.x, z: spot.end.y, yaw: spot.yaw, visible: true, dt: 1 / 20 };
    let sum = 0, frames = 0;
    for (let i = 0; i <= 280; i++) {
      avatar.update({ ...opts, life: { ...spot, choreography: true, t: i / 20, weight: 1 } });
      if (i < 60) continue;
      root.updateMatrixWorld(true);
      const face = new T.Vector3(0, 0, -1).applyQuaternion(turn().multiply(rest));
      sum += (Math.asin(-face.y) * 180) / Math.PI;
      frames++;
    }
    avatar.update({ ...opts, life: null });
    const down = sum / frames;
    assert.ok(down > 26 && down < 50, `${id}: face ${Math.round(down)} degrees down`);
  }
});
