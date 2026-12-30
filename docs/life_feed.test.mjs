import test from 'node:test';
import assert from 'node:assert/strict';
import { feedShift } from './life_feed_handles.js';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
import {loadFigure} from '../tools/figure_fixture.mjs';
for(const figure of ['fallback','B','real'])test(
  figure+' 4C feeding: both palms follow the jar, measured portions land before either dog eats',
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
    const { avatar, THREE: T, bone } = figure==='fallback'?await load():await loadFigure(figure);
    // Night idle yawns must not close the eyes during the first pour.
    globalThis.document = {
      getElementById: (id) => (id === 'daylightToggle' ? { textContent: '夜晚' } : null),
    };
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
    // The scanned portrait paints the irises in its shader. The old
    // almond meshes stay in the buffer but no longer have drawn triangles.
    const portrait=avatar.root.getObjectByName('owner-v7-r5');
    const shader={...T.ShaderLib.standard,uniforms:{}};
    portrait?.material.onBeforeCompile(shader);
    const samples = [];
    const previous = [0, 0];
    for (let i = 0; i < 840; i++) {
      const t = (pose.t = i / 60);
      avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: pose });
      cam.position.copy(head.localToWorld(v.set(0, 0.2, 1)));
      cam.updateMatrixWorld();
      outfit.onBeforeRender(null, null, cam);
      if ([282, 570, 744].includes(i))
        samples.push(pupils.map((p,j)=>portrait ? shader.uniforms.glance.value.toArray() : center(p).sub(center(whites[j])).toArray()));
      const jar = find('feed-jar'),
        grains = find('feed-grains'),
        spout = find('feed-spout');
      // Match the wide preview at first, second and both dogs eating.
      head.localToWorld(eye.set(0, 0.175, 0.256));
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
      const gap = jar.localToWorld(v.set(-7 + feedShift[0][0], 0, feedShift[0][1])).distanceTo(bone('palml').getWorldPosition(s));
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
      assert.ok(
        first > eat + 0.002 && second < eat - 0.002,
        'iris follows the two bowls and returns to centre',
      );
    }
    assert.ok(error < 2 && pitch > 52 && step < 2);
    assert.ok(worst < 0.5 && offset < 1);
    assert.ok(flow.every((n) => n > 50) && landed.every((n) => n > 30));
    assert.equal(find('feed-grains').count, 0);
    avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: null });
    assert.equal(find('feed-grains').parent.parent.visible, false);
  },
);

test('4C feed: both hands clasp the pivot handles and release on cancel', { skip }, async () => {
  const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(m, () => m.furniture);
  const life = { ...station('feed', m.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
  avatar.update(opts);
  const skin = avatar.root.getObjectByName('outfit-baked');
  const v = new T.Vector3(),
    matrix = new T.Matrix4(),
    local = new T.Vector3();
  const hands = ['l', 'r'].map((side, i) => {
    const thumb = bone('thumb1' + side),
      wrist = bone('palm' + side);
    const tips = ['thumb-' + side, ...[0, 1, 2, 3].map((n) => 'finger-' + side + '-' + n + '-c')];
    const match = new RegExp('^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-' + side);
    const pads = skin.userData.parts
      .filter((p) => match.test(p.name))
      .map((part) => ({ part, index: tips.indexOf(part.name.slice(7)) }));
    assert.equal(pads.filter((p) => p.index >= 0).length, 5);
    return {
      thumb,
      wrist,
      pads,
      start: thumb.position.clone(),
      from: i ? 47 : 143,
      last: new T.Quaternion(),
      gaps: tips.map(() => 0),
      step: 0,
      clear: Infinity,
      rail: Infinity,
    };
  });
  // The idle sway moves his shoulders, so the grip must hold wherever in that
  // cycle the chore happens to start.
  for (const wait of [0, 137, 253, 390, 514, 777]) {
  for (let i = 0; i < wait; i++) avatar.update(opts);
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    for (const [side, h] of hands.entries()) {
      const bar = avatar.root.getObjectByName('life-feed-grip-' + side);
      if (i) h.step = Math.max(h.step, (h.last.angleTo(h.wrist.quaternion) * 180) / Math.PI);
      h.last.copy(h.wrist.quaternion);
      matrix.copy(bar.parent.matrixWorld).invert().multiply(skin.matrixWorld);
      const check = (i % 4 === 0 && i <= 144) || [240, 420, 570].includes(i);
      const rails = check
        ? bar.parent.children
            .filter((c) => c.name === 'life-feed-rail')
            .flatMap((c) => c.geometry.parameters.path.getPoints(40))
        : null;
      if (check) assert.equal(rails.length, 164);
      for (const { part, index } of h.pads) {
        let gap = Infinity;
        for (let j = 0; j < part.vertexCount; j++) {
          skin.getVertexPosition(part.vertexStart + j, v).applyMatrix4(matrix);
          if (rails) for (const p of rails) h.rail = Math.min(h.rail, v.distanceTo(p) - 0.83);
          local.copy(v).sub(bar.position);
          gap = Math.min(
            gap,
            Math.max(
              Math.hypot(local.x, local.z) - 1.25,
              Math.abs(local.y) - bar.geometry.parameters.height / 2,
            ),
          );
        }
        h.clear = Math.min(h.clear, gap);
        if (i >= h.from && index >= 0) h.gaps[index] = Math.max(h.gaps[index], Math.abs(gap));
      }
    }
  }
  avatar.update(opts);
  }
  console.log(hands.map(({ gaps, step, clear, rail }) => ({ gaps, step, clear, rail })));
  for (const h of hands) {
    assert.ok(h.clear >= 0 && h.rail >= 0 && h.gaps.every((g) => g < 0.1) && h.step < 9);
    assert.ok(h.thumb.position.distanceTo(h.start) < 1e-6);
  }
});
test('feeding handles and lid have independent opt-outs', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeFeedHandles=off' };
    assert.equal((await import('./life_feed_handles.js?plain')).handled, false);
    globalThis.location = { search: '?lifeFeedLid=off' };
    assert.equal((await import('./life_feed_lid.js?plain')).lidEnabled, false);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test(
  '4C feed: stock follows both pours, settles between bowls and replays after a seek',
  { skip },
  async () => {
    const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(model, () => model.furniture);
    const life = { ...station('feed', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
    const { avatar, THREE: T } = await load();
    const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
    function at(t) {
      life.t = t;
      avatar.update({ ...opts, life });
      return avatar.root.getObjectByName('life-feed-stock');
    }
    const stock = at(0);
    const spout = avatar.root.getObjectByName('life-feed-spout');
    const flying = avatar.root.getObjectByName('life-feed-grains');
    const m = new T.Matrix4(),
      v = new T.Vector3(),
      mouth = new T.Vector3();
    const last = Array.from({ length: 172 }, () => new T.Vector3());
    const samples = new Map();
    let count = 172,
      step = 0,
      gap = 0,
      lipChecks = 0,
      peak = -Infinity;
    for (let i = 0; i < 840; i++) {
      const t = i / 60;
      at(t);
      const released = [3.61, 8.61].reduce(
        (n, start) => n + Math.min(86, Math.max(0, Math.floor(((t - start) * 24) / 0.39 + 1e-9) + 1)),
        0,
      );
      assert.equal(stock.count, 172 - released);
      for (let j = stock.count; j < count; j++) gap = Math.max(gap, last[j].distanceTo(spout.position));
      count = stock.count;
      for (let j = 0; j < count; j++) {
        stock.getMatrixAt(j, m);
        v.setFromMatrixPosition(m);
        if (i) step = Math.max(step, v.distanceTo(last[j]));
        if (i === 420) peak = Math.max(peak, v.y);
        last[j].copy(v);
      }
      if (i === 240 || i === 540) {
        flying.parent.worldToLocal(spout.getWorldPosition(mouth));
        let nearest = Infinity;
        for (let j = flying.count - 24; j < flying.count; j++) {
          flying.getMatrixAt(j, m);
          nearest = Math.min(nearest, v.setFromMatrixPosition(m).distanceTo(mouth));
        }
        assert.ok(nearest < 0.3);
        lipChecks++;
      }
      if ([0, 253, 420, 558, 720].includes(i))
        samples.set(t, stock.instanceMatrix.array.slice(0, count * 16));
    }
    console.log({ step, gap, peak });
    assert.ok(lipChecks === 2 && count === 0 && step < 2 && gap < 0.5 && peak < 0);
    for (const [t, sample] of [...samples].reverse()) {
      at(t);
      assert.deepEqual(stock.instanceMatrix.array.slice(0, stock.count * 16), sample);
    }
    at(14);
    assert.equal(stock.count, 172);
    avatar.update(opts);
    assert.equal(stock.parent.parent.parent.visible, false);
  },
);
test('lifePortions=off keeps the solid dispenser', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifePortions=off' };
    assert.equal((await import('./life_portions.js?plain')).showPortions, false);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test(
  '4C feed review frames: full to shoulder, half, second pour and empty with compact handles',
  { skip },
  async () => {
    const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(model, () => model.furniture);
    const life = { ...station('feed', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
    const { avatar, THREE: T, bone } = await load();
    const opts = { visible: true, dt: 1 / 20, x: life.end.x, z: life.end.y, yaw: life.yaw };
    const pos = new T.Vector3(),
      other = new T.Vector3(),
      m = new T.Matrix4();
    const expected = new Map([
      [56, 172],
      [120, 86],
      [182, 55],
      [232, 0],
    ]);
    for (let frame = 0; frame <= 232; frame++) {
      life.t = frame / 20;
      avatar.update({ ...opts, life });
      if (!expected.has(frame)) continue;
      const stock = avatar.root.getObjectByName('life-feed-stock');
      const shell = stock.parent.children[0];
      assert.equal(stock.count, expected.get(frame));
      assert.ok(shell.material.opacity < 0.2);
      const radius = 6.5 * shell.scale.x;
      let top = -Infinity;
      for (let i = 0; i < stock.count; i++) {
        stock.getMatrixAt(i, m);
        top = Math.max(top, m.elements[13] + m.elements[5]);
      }
      if (frame === 56) assert.ok(top >= 5.25, 'fill the transparent shell to the shoulder band');
      if (frame === 120) assert.ok(top < 0);
      for (const side of [0, 1]) {
        const bar = avatar.root.getObjectByName('life-feed-grip-' + side);
        const extent = Math.abs(bar.position.x) + bar.geometry.parameters.radiusTop;
        const ratio = (extent - radius) / (2 * radius);
        assert.ok(ratio > 0.29 && ratio < 0.36);
        const wrist = bone(side ? 'palmr' : 'palml');
        bar.parent.worldToLocal(wrist.getWorldPosition(pos));
        // Each wrist holds its own place beside the axle (fingers-forward grip).
        const [sx, sz] = feedShift[side];
        bar.parent.worldToLocal(wrist.getWorldPosition(pos));
        assert.ok(pos.distanceTo(other.set((side ? 7 : -7) + sx, 0, sz)) < 0.05);
        stock.parent.getWorldPosition(pos);
        bar.parent.worldToLocal(pos);
        assert.ok(pos.distanceTo(other.set(0, -4, -9.5)) < 0.01);
        if (side) console.log({ frame, count: stock.count, top, ratio });
      }
    }
  },
);

test('4C feeding flap clears both streams, then seals between servings and at rest', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('feed', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
  const p = new T.Vector3(), m = new T.Matrix4();
  let last = 0;
  const checked = [0, 0];
  for (let frame = 0; frame < 840; frame++) {
    life.t = frame / 60;
    avatar.update({ ...opts, life });
    const lid = avatar.root.getObjectByName('life-feed-lid');
    const grains = avatar.root.getObjectByName('life-feed-grains');
    const angle = lid.parent.rotation.x;
    assert.ok(Math.abs(angle - last) < 0.16, 'continuous hinge motion');
    last = angle;
    const beat = life.t - (life.t >= 8 ? 5 : 0);
    if (beat <= 3 || beat >= 6) {
      assert.equal(angle, 0);
      lid.parent.parent.worldToLocal(lid.getWorldPosition(p));
      assert.ok(p.distanceTo(p.clone().set(0, 10.12, 0)) < 0.001);
    }
    if (beat < 3.6 || beat > 5.4) continue;
    assert.ok(angle > Math.PI / 2);
    for (let i = 0; i < grains.count; i++) {
      grains.getMatrixAt(i, m);
      grains.parent.localToWorld(p.setFromMatrixPosition(m));
      lid.worldToLocal(p);
      if (p.length() > 25) continue;
      checked[Number(life.t >= 8)]++;
      assert.ok(Math.hypot(p.x, p.z) > 5.6 || p.y < -1.04 || p.y > 2.42, 'pellet clears lid');
    }
  }
  assert.ok(checked.every((n) => n > 100));
});

test('both LIFE bowls rest on the floor with an unobstructed interior before either pour', { skip }, async () => {
  const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(m, () => m.furniture);
  const meal = station('feed', m.furniture, nav, nav.spawn());
  const { avatar, THREE: T } = await load();
  const life = { ...meal, weight: 1, choreography: true };
  for (let frame = 0; frame <= 56; frame++) {
    life.t = frame / 20;
    avatar.update({ visible: true, dt: 1 / 20, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life });
  }
  const ray = new T.Raycaster();
  for (const i of [0, 1]) {
    const food = avatar.root.getObjectByName('life-serving-' + i);
    assert.equal(food.visible, false);
    const bowl = food.parent;
    const base = bowl.parent;
    base.updateWorldMatrix(true, true);
    const solids = base.children.filter((part) => part.isMesh && !part.isInstancedMesh);
    const down = new T.Vector3(0, -1, 0).transformDirection(bowl.matrixWorld);
    for (const r of [1, 3, 6.5]) {
      for (let j = 0; j < 16; j++) {
        const a = j * Math.PI / 8;
        const origin = bowl.localToWorld(new T.Vector3(r * Math.cos(a), 16, r * Math.sin(a)));
        ray.set(origin, down);
        const hit = ray.intersectObjects(solids, false)[0];
        assert.ok(hit?.object === bowl, 'no support should cross the food cavity');
        assert.ok(Math.abs(bowl.worldToLocal(hit.point).y - 7) < 0.001);
      }
    }
    bowl.geometry.computeBoundingBox();
    assert.equal(bowl.geometry.boundingBox.min.y + bowl.position.y, 0);
    assert.equal(bowl.geometry.boundingBox.max.y + bowl.position.y, 14);
  }
});

test('4C feed: both wrists follow their forearms while holding the side grips', { skip }, async () => {
  const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(m, () => m.furniture);
  const life = { ...station('feed', m.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
  avatar.update(opts);
  const forearm = new T.Vector3(), elbow = new T.Vector3(), fingers = new T.Vector3(), turned = new T.Quaternion();
  const bend = [0, 0];
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    if (life.t < 2.4) continue; // still reaching round to the grips
    for (const [side, name] of ['palml', 'palmr'].entries()) {
      const wrist = bone(name);
      wrist.getWorldPosition(forearm).sub(wrist.parent.getWorldPosition(elbow));
      fingers.set(0, 1, 0).applyQuaternion(wrist.getWorldQuaternion(turned));
      bend[side] = Math.max(bend[side], (forearm.angleTo(fingers) * 180) / Math.PI);
    }
  }
  console.log({ bend });
  assert.ok(Math.max(...bend) < 65, `feeding wrists folded ${bend.map((b) => b.toFixed(0))} degrees`);
});
