import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { stir } from './life_story.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C stove: spatula sweeps the pan, clears the toss and follows the wrist', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const place = station('cook', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const pose = { ...place, weight: 1, choreography: true };
  const v = new T.Vector3(),
    edge = new T.Vector3(),
    eye = new T.Vector3(),
    ray = new T.Vector3(),
    last = new T.Vector3();
  let lifted = 0,
    wrist = 0,
    rim = Infinity;
  let lowest = Infinity,
    highest = -Infinity,
    n = 0,
    step = 0,
    error = 0,
    away = Infinity;
  for (let i = 0; i <= 889; i++) {
    const t = (pose.t = i / 60);
    avatar.update({ visible: true, dt: 1 / 60, x: place.end.x, z: place.end.y, yaw: place.yaw, life: pose });
    if (t < 5) continue;
    const { lift, toss } = stir(t);
    const pan = avatar.root.getObjectByName('life-wok-0').parent;
    const spatula = pan.parent.getObjectByName('life-R').children[0];
    for (const x of [-3.5, 3.5])
      for (const z of [-0.65, 0.65]) {
        pan.worldToLocal(spatula.localToWorld(v.set(x, -24, z)));
        if (Math.hypot(v.x - 18, v.z + 18) < 17) {
          if (spatula.parent.scale.x < 0.001) continue;
          rim = Math.min(rim, v.y + 2.2);
        }
      }
    if (t < 6.2 || t > 13.8) continue;
    wrist = Math.max(wrist, spatula.getWorldPosition(v).distanceTo(bone('palmr').getWorldPosition(ray)));
    spatula.localToWorld(edge.set(0, -24, 0));
    if (i > 372) step = Math.max(step, last.distanceTo(edge));
    last.copy(edge);
    pan.worldToLocal(edge);
    if (toss > 0.6) away = Math.min(away, edge.x - 18);
    if (lift > 0.01) continue;
    if (
      pan.children.some(
        (o) => o.name.startsWith('life-wok-') && o.position.y > 0.6 && o.position.distanceTo(edge) < 6,
      )
    )
      lifted++;
    const height = edge.y + 2.2;
    const radius = Math.hypot(edge.x - 18, edge.z + 18);
    lowest = Math.min(lowest, height);
    highest = Math.max(highest, height);
    if (height >= 0 && height < 1.2 && radius < 13) n++;
    const head = bone('head');
    head.localToWorld(eye.set(0, 0.211, 0.256));
    ray.set(0, -Math.sin(0.37), Math.cos(0.37)).transformDirection(head.matrixWorld);
    pan.localToWorld(v.set(18, 0, -18));
    error = Math.max(error, (ray.angleTo(v.sub(eye)) * 180) / Math.PI);
  }
  console.log({ lowest, highest, n, step, error, away, lifted, wrist, rim });
  assert.ok(rim >= 0 && lowest >= 0 && n > 190, 'cutting edge should stir at the surface');
  assert.ok(lifted > 50 && away > 15, 'carry pieces, then clear the flight path');
  assert.ok(step < 2 && wrist < 0.1 && error < 2);
});

test('4C stove: both grips stay closed through the toss and release on cancel', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('cook', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T, bone } = await load();
  const skin = avatar.root.getObjectByName('outfit-baked');
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
  const v = new T.Vector3();
  // Capture the neutral mixer pose, not the raw GLB bind pose.
  avatar.update(opts);
  const hands = ['l', 'r'].map((side) => {
    const thumb = bone('thumb1' + side);
    const tips = ['thumb-' + side, ...[0, 1, 2, 3].map((i) => 'finger-' + side + '-' + i + '-c')];
    const match = new RegExp('^outfit-(finger|smooth-hand|thumb|hand-fingers|nail)-' + side);
    const pads = skin.userData.parts
      .filter((p) => match.test(p.name))
      .map((part) => ({ part, index: tips.indexOf(part.name.slice(7)) }));
    assert.equal(pads.filter((p) => p.index >= 0).length, 5);
    return {
      thumb,
      palm: bone('palm' + side),
      last: new T.Quaternion(),
      step: 0,
      start: thumb.position.clone(),
      pads,
      gaps: tips.map(() => 0),
      min: Infinity,
      frames: 0,
    };
  });
  for (let i = 0; i <= 831; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    for (const h of hands) {
      if (i) h.step = Math.max(h.step, (h.last.angleTo(h.palm.quaternion) * 180) / Math.PI);
      h.last.copy(h.palm.quaternion);
    }
    if (i < 60) continue;
    const pan = avatar.root.getObjectByName('life-wok-0').parent;
    const tools = [pan.children[0], pan.parent.getObjectByName('life-R').children[0].children[0]];
    for (const [side, h] of hands.entries()) {
      if (side && i < 366) continue;
      h.frames++;
      const tool = tools[side];
      const local = tool.matrixWorld.clone().invert().multiply(skin.matrixWorld);
      for (const { part, index } of h.pads) {
        let gap = Infinity;
        for (let j = 0; j < part.vertexCount; j++) {
          skin.getVertexPosition(part.vertexStart + j, v).applyMatrix4(local);
          const d = side
            ? Math.max(Math.hypot(v.x, v.z) - 1.25, Math.abs(v.y) - 12.5)
            : Math.max(Math.abs(v.x) - 2, Math.abs(v.y) - 2, Math.abs(v.z) - 10);
          gap = Math.min(gap, d);
        }
        h.min = Math.min(h.min, gap);
        if (index >= 0) h.gaps[index] = Math.max(h.gaps[index], Math.abs(gap));
      }
    }
  }
  avatar.update(opts);
  console.log(hands.map(({ min, gaps, frames, step }) => ({ min, gaps, frames, step })));
  for (const h of hands) {
    assert.ok(h.step < 9, 'wrist change in degrees per frame');
    assert.ok(h.min >= 0 && h.frames > 450 && h.gaps.every((g) => g < 0.1));
    assert.ok(h.thumb.position.distanceTo(h.start) < 1e-6);
  }
});

test('4C stove: grasp before lifting, clear the crock and dock before releasing', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('cook', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
  const v = new T.Vector3(),
    last = new T.Vector3(),
    rest = new T.Vector3(),
    palm = bone('palmr');
  const q = new T.Quaternion(),
    lastPalm = new T.Vector3();
  let wrist = 0,
    step = 0,
    drift = 0,
    gap = 0,
    radius = 0,
    floor = Infinity,
    clear = 0;
  for (let i = 0; i <= 1200; i++) {
    const t = (life.t = i / 60);
    avatar.update({ ...opts, life });
    const crock = avatar.root.getObjectByName('life-crock');
    const tool = crock.parent.parent.getObjectByName('life-R').children[0];
    assert.equal(tool.parent.scale.x, 1);
    if (i) wrist = Math.max(wrist, (q.angleTo(palm.quaternion) * 180) / Math.PI);
    q.copy(palm.quaternion);
    crock.worldToLocal(tool.localToWorld(v.set(0, -24, 0)));
    if (!i) rest.copy(v);
    else step = Math.max(step, last.distanceTo(v));
    last.copy(v);
    if (t <= 4.65 || (t >= 15.4 && t <= 18.65)) drift = Math.max(drift, rest.distanceTo(v));
    if (i === 312 || i === 891) clear += Number(v.y > 19);
    if ((t >= 4.53 && t <= 15.5) || t >= 18.53)
      gap = Math.max(gap, tool.getWorldPosition(v).distanceTo(palm.getWorldPosition(lastPalm)));
    // Test cross-sections along the wooden shaft as it passes through the lip.
    for (let h = -12.5; h <= 12.5; h += 0.5) {
      crock.worldToLocal(tool.children[0].localToWorld(v.set(0, h, 0)));
      if (v.y <= 13.75 && Math.hypot(v.x, v.z) < 15) radius = Math.max(radius, Math.hypot(v.x, v.z) + 1.25);
    }
    for (const x of [-3.5, 3.5])
      for (const y of [-24, -16])
        for (const z of [-0.65, 0.65]) {
          crock.worldToLocal(tool.localToWorld(v.set(x, y, z)));
          const r = Math.hypot(v.x, v.z);
          if (r < 7.5) floor = Math.min(floor, v.y);
          if (v.y <= 12.5 && r < 15) radius = Math.max(radius, r);
        }
  }
  console.log({ wrist, step, drift, gap, radius, floor, clear });
  assert.ok(wrist < 9 && step < 3);
  assert.ok(drift < 0.1 && gap < 0.1);
  assert.ok(floor >= 1 && radius < 6.45 && clear === 2);
  avatar.update(opts);
  assert.ok(!avatar.root.getObjectByName('life-crock')?.parent.parent.visible);
});

test('4C stove: the spatula wrist stays under 60 degrees', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const place = station('cook', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const root = avatar.root;
  const at = (name) => bone(name).getWorldPosition(new T.Vector3());
  const opts = { visible: true, dt: 1 / 20, x: place.end.x, z: place.end.y, yaw: place.yaw };
  let worst = 0;
  for (let i = 0; i <= 560; i++) {
    avatar.update({ ...opts, life: { ...place, weight: 1, choreography: true, t: i / 20 } });
    if (i < 30) continue;
    root.updateMatrixWorld(true);
    const palm = at('palmr');
    const fore = palm.clone().sub(at('lowerarmr'));
    worst = Math.max(worst, (fore.angleTo(at('middlehandr').sub(palm)) * 180) / Math.PI);
  }
  avatar.update({ ...opts, life: null });
  assert.ok(worst < 60, `right wrist bent ${Math.round(worst)} degrees`);
});
