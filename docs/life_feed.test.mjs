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
  async (testCase) => {
    const oldDocument = globalThis.document;
    testCase.after(() => {
      if (oldDocument === undefined) delete globalThis.document;
      else globalThis.document = oldDocument;
    });
    const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(M, () => M.furniture);
    const meal = station('feed', M.furniture, nav, nav.spawn());
    const { avatar, THREE: T, bone } = await load();
    // Night idle yawns must not close the eyes during the first pour.
    globalThis.document = { getElementById: (id) => (id === 'daylightToggle' ? { textContent: '夜晚' } : null) };
    const pose = { ...meal, weight: 1, choreography: true };
    const find = (n) => avatar.root.getObjectByName('life-' + n);
    const v = new T.Vector3(),
      s = new T.Vector3(),
      m = new T.Matrix4();
    let worst = 0,
      landed = [0, 0],
      flow = [0, 0],
      offset = 0;
    const head = bone('head'),
      eye = new T.Vector3(),
      forward = new T.Vector3(),
      goal = new T.Vector3(),
      previousRay = new T.Vector3();
    let error = 0,
      step = 0,
      pitch = 90;
    const outfit = avatar.root.getObjectByName('outfit-baked');
    const cam = new T.PerspectiveCamera();
    const pupils = outfit.userData.parts.filter((p) => p.name === 'outfit-almond-eye');
    const whites = outfit.userData.parts.filter((p) => p.name === 'outfit-eye-white');
    const center = (p) => {
      const u = new T.Vector3();
      for (let i = 0; i < p.vertexCount; i++)
        u.add(outfit.localToWorld(outfit.getVertexPosition(p.vertexStart + i, v)));
      return head.worldToLocal(u.divideScalar(p.vertexCount));
    };
    const samples = [];
    const previous = [0, 0];
    for (let i = 0; i < 840; i++) {
      const t = (pose.t = i / 60);
      avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: pose });
      cam.position.copy(head.localToWorld(v.set(0, 0.2, 1)));
      cam.updateMatrixWorld();
      outfit.onBeforeRender(null, null, cam);
      if ([282, 570, 744].includes(i))
        samples.push(pupils.map((p, j) => center(p).sub(center(whites[j])).toArray()));
      const jar = find('feed-jar'),
        grains = find('feed-grains'),
        spout = find('feed-spout');
      // Match the wide preview at first, second and both dogs eating.
      head.localToWorld(eye.set(0, 0.211, 0.256));
      forward.set(0, -Math.sin(0.37), Math.cos(0.37)).transformDirection(head.matrixWorld);
      if (i > 90) step = Math.max(step, (previousRay.angleTo(forward) * 180) / Math.PI);
      previousRay.copy(forward);
      if ((t >= 3.7 && t <= 5.4) || (t >= 8.7 && t <= 10.4) || (t >= 12 && t <= 12.7)) {
        grains.parent.localToWorld(goal.set(t < 6 ? -13 : t < 11 ? 14 : 0.5, 14, -38));
        error = Math.max(error, (forward.angleTo(goal.sub(eye)) * 180) / Math.PI);
        pitch = Math.min(
          pitch,
          (Math.asin(-v.set(0, 0, 1).transformDirection(head.matrixWorld).y) * 180) / Math.PI,
        );
      }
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
    console.log({ error, step, pitch, worst, offset, landed, flow });
    assert.equal(pupils.length, 2);
    assert.equal(samples.length, 3);
    for (const pair of samples)
      for (const [, y] of pair) assert.ok(y < -0.004, 'iris should sit below the eye centre');
    for (const j of [0, 1]) {
      const [first, second, eat] = samples.map((pair) => pair[j][0]);
      assert.ok(first > eat + 0.002 && second < eat - 0.002, 'iris follows the two bowls and returns to centre');
    }
    assert.ok(error < 2 && pitch > 52 && step < 2);
    assert.ok(worst < 0.5 && offset < 1);
    assert.ok(flow.every((n) => n > 50) && landed.every((n) => n > 30));
    assert.equal(find('feed-grains').count, 0);
    avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: null });
    assert.equal(find('feed-grains').parent.parent.visible, false);
  },
);
