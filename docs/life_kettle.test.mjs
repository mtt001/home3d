// The pour-over kettle must be held by its handle, with the spout over the filter (2026-12-22).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { applyKitchenPhoto } from './kitchen_photo.js';
import { coffeeTargets, KETTLE, SPOT, spotPlan } from './kitchen_coffee.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const items = applyKitchenPhoto(structuredClone(model.furniture));
const nav = createNav(model, () => items);
const brew = station('brew', items, nav, nav.spawn());

test('pouring wrist keeps the spout over the filter', () => {
  const [, right] = coffeeTargets('brew', 9);
  const [x, y, z] = KETTLE.tip, c = Math.cos(KETTLE.yaw), s = Math.sin(KETTLE.yaw);
  const tip = [right[0] + x * c + z * s, right[1] - (z * c - x * s), right[2] + y];
  const over = [-SPOT.dripper[0], SPOT.dripper[2] + 45];
  assert.ok(Math.hypot(tip[0] - over[0], tip[1] - over[1]) < 3, `spout ${tip}`);
});

test('real 4C pour-over: the right hand wraps the kettle handle', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  const root = avatar.root;
  const pos = { x: brew.end.x, z: brew.end.y, yaw: brew.yaw, visible: true, dt: 1 / 60 };
  const pose = { ...brew, choreography: true, weight: 1 };
  const mesh = root.getObjectByName('outfit-baked');
  const pads = mesh.userData.parts.filter((p) => /^outfit-(hand-fingers|finger)-r/.test(p.name));
  const v = new T.Vector3();
  for (let frame=0;frame<=26*60;frame++) {
    const t=frame/60;
    avatar.update({ ...pos, life: { ...pose, t } });
    if(![20,22,24,26].includes(t))continue;
    const bar = root.getObjectByName('life-kettle-handle');
    let touching = 0, inside = 0;
    for (const pad of pads) for (let j = 0; j < pad.vertexCount; j++) {
      bar.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(pad.vertexStart + j, v)));
      if (Math.abs(v.y) > 6) continue;
      const gap = Math.hypot(v.x, v.z) - 1.25;
      if (gap < 0.6) touching++;
      if (gap < -0.9) inside++;
    }
    assert.ok(touching >= 12, `t=${t}: only ${touching} finger points reach the handle`);
    assert.ok(inside < touching, `t=${t}: fingers sunk into the handle`);
    const kettle = root.getObjectByName('life-kettle');
    const tip = kettle.localToWorld(new T.Vector3(10,11,0));
    if (t === 24) {
      const over = spotPlan(brew.anchor, SPOT.dripper);
      assert.ok(Math.hypot(tip.x - over.x, tip.z - over.y) < 6, 'spout misses the filter');
    }
  }
  avatar.update({ ...pos, life: null });
});

test('real 4C pour-over: the pouring elbow stays beside the ribs, not behind the back', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  const root = avatar.root, bones = {};
  root.traverse((n) => { if (n.isBone) bones[n.name.toLowerCase()] = n; });
  const z = (name) => root.worldToLocal(bones[name].getWorldPosition(new T.Vector3())).z;   // +z is behind him
  const opts = { x: brew.end.x, z: brew.end.y, yaw: brew.yaw, visible: true, dt: 1 / 20 };
  let behind = 0, frames = 0;
  for (let i = 0; i <= 600; i++) {
    avatar.update({ ...opts, life: { ...brew, choreography: true, t: i / 20, weight: 1 } });
    if (i < 40) continue;
    frames++;
    if (z('lowerarmr') - z('torso') > 3) behind++;
  }
  assert.ok(behind / frames < 0.1, `elbow behind the back in ${Math.round((100 * behind) / frames)}% of frames`);
});
