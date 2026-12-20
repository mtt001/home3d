import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('4C milk: separate cap, tip to lower lip, reseal and return before door closes', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const a = station('fridge', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const { root } = avatar;
  const pose = { ...a, choreography: true, weight: 1 };
  const opts = { visible: true, x: a.end.x, z: a.end.y, yaw: a.yaw, dt: 1 / 60 };
  const find = (name) => root.getObjectByName('life-milk' + name);
  const outfit = root.getObjectByName('outfit-baked');
  const pads = outfit.userData.parts.filter((p) =>
    /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/.test(p.name),
  );
  const v = new T.Vector3();
  const distance = (obj, side, r, h) => {
    let d = Infinity;
    for (const p of pads) {
      if (!p.name.includes('-' + side)) continue;
      for (let j = 0; j < p.vertexCount; j++) {
        outfit.localToWorld(outfit.getVertexPosition(p.vertexStart + j, v));
        obj.worldToLocal(v);
        d = Math.min(d, Math.max(Math.hypot(v.x, v.z) - r, Math.abs(v.y) - h));
      }
    }
    return d;
  };
  let last,
    step = 0,
    gap = 0,
    lipFrames = 0,
    grip = 0;
  for (let i = 0; i <= 840; i++) {
    const t = (pose.t = i / 60);
    avatar.update({ ...opts, life: pose });
    const bottle = find('-body'),
      cap = find('-cap'),
      rim = find('-rim');
    const now = [bottle, cap, bone('palml'), bone('palmr'), bone('fseg-l-1-c'), bone('fseg-r-1-c')].map((o) =>
      o.getWorldPosition(new T.Vector3()),
    );
    if (last && i > 100) step = Math.max(step, ...now.map((p, j) => p.distanceTo(last[j])));
    last = now;
    const seated = bottle.localToWorld(new T.Vector3(0, 11.25, 0)).distanceTo(now[1]);
    if (t < 4.25 || t > 8.55) {
      assert.ok(seated < 0.01);
      assert.ok(Math.abs(cap.rotation.y - 0.94) < 0.001);
    }
    if (t >= 4.7 && t <= 8.1) assert.ok(Math.abs(cap.rotation.y - 0.18) < 0.001);
    if (t > 5.32 && t < 7.48) assert.ok(seated > 14);
    if (t >= 6.15 && t <= 6.7) {
      const lip = bone('head').localToWorld(new T.Vector3(0, 0.0103, 0.254));
      gap = Math.max(gap, lip.distanceTo(rim.getWorldPosition(v)));
      lipFrames++;
    }
    if (t >= 4.7 && t <= 8.1 && i % 6 === 0) {
      grip = Math.max(grip, Math.abs(distance(bottle, 'r', 3.6, 7)), Math.abs(distance(cap, 'l', 2.13, 1.075)));
    }
    if (t >= 9.8) {
      const center = root.worldToLocal(now[0].clone());
      assert.ok(center.distanceTo(v.set(19, 107.5 - root.position.y, -38)) < 0.01);
    }
  }
  console.log({ step, gap, lipFrames, grip });
  assert.ok(step < 2 && lipFrames >= 33 && gap < 0.01 && grip < 0.15);
  avatar.update(opts);
  assert.equal(find('').parent.parent.visible, false);
});
test('lifeMilk=off retains the previous routine', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeMilk=off' };
    const classic = await import('./life_milk.js?classic');
    assert.equal(classic.milkSip, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});
