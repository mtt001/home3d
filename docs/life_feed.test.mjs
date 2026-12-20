import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test(
  '4C feeding: both palms follow the jar, measured portions land before either dog eats',
  { skip },
  async () => {
    const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(M, () => M.furniture);
    const meal = station('feed', M.furniture, nav, nav.spawn());
    const { avatar, THREE: T, bone } = await load();
    const pose = { ...meal, weight: 1, choreography: true };
    const find = (n) => avatar.root.getObjectByName('life-' + n);
    const v = new T.Vector3(),
      s = new T.Vector3(),
      m = new T.Matrix4();
    let worst = 0,
      landed = [0, 0],
      flow = [0, 0],
      offset = 0;
    const previous = [0, 0];
    for (let i = 0; i < 840; i++) {
      const t = (pose.t = i / 60);
      avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: pose });
      const jar = find('feed-jar'),
        grains = find('feed-grains'),
        spout = find('feed-spout');
      const gap = jar.localToWorld(v.set(-7, 0, 0)).distanceTo(bone('palml').getWorldPosition(s));
      if (t >= 2.4) worst = Math.max(worst, gap);
      grains.parent.worldToLocal(spout.getWorldPosition(s));
      assert.ok(grains.count <= 108);
      for (let j = 0; j < 2; j++) {
        const bowl = find('serving-' + j);
        const elapsed = t - 5 * j;
        if (elapsed < 4 - 1e-5) assert.ok(!bowl.visible);
        if (elapsed > 5.4 && t < 11.1) assert.ok(bowl.visible && bowl.position.y > 13.9);
        if (t < 11) assert.ok(bowl.position.y >= previous[j]);
        if (t > 11.5) assert.ok(bowl.position.y <= previous[j]);
        previous[j] = bowl.position.y;
        if (elapsed < 4.02 || elapsed > 4.98) continue;
        const x = j ? 14 : -13;
        offset = Math.max(offset, Math.hypot(s.x - x, s.z + 38));
        assert.equal(grains.count, 42 * (j + 1) + 24);
        let high = 0;
        for (let k = grains.count - 24; k < grains.count; k++) {
          grains.getMatrixAt(k, m);
          v.setFromMatrixPosition(m);
          assert.ok(Math.hypot(v.x - x, v.z + 38) < 5);
          high = Math.max(high, v.y);
          if (v.y < 23) landed[j]++;
        }
        assert.ok(Math.abs(high - s.y) < 0.3);
        flow[j]++;
      }
    }
    console.log({ worst, offset, landed, flow });
    assert.ok(worst < 0.5 && offset < 1);
    assert.ok(flow.every((n) => n > 50) && landed.every((n) => n > 30));
    assert.equal(find('feed-grains').count, 0);
    avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: null });
    assert.equal(find('feed-grains').parent.parent.visible, false);
  },
);
