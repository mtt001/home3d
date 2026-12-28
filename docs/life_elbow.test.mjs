// Feeding jar and stove wrists and elbows over whole cycles on the real rig (2026-12-23).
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

// [scene, side, wrist bend at most (degrees), elbow behind the shoulder at most (cm)]
const LIMITS = [
  ['coffee', 'r', 56, 10], ['coffee', 'l', 48, 10],   // 47 since the fingers touch the cup's base
 
  ['bowls', 'r', 42, 10], ['feed', 'r', 43, 17],
  ['feed', 'l', 44, 17], ['cook', 'l', 20, 12], ['cook', 'r', 52, 15]];

for (const [id, side, maxBend, maxBack] of LIMITS)
  test(`4C ${id}: ${side === 'l' ? 'left' : 'right'} wrist in line, elbow not thrown back`, { skip }, async () => {
    const { avatar, THREE: T, bone } = await load();
    const root = avatar.root, at = (name) => bone(name).getWorldPosition(new T.Vector3());
    const spot = station(id, items, nav, nav.spawn());
    const opts = { x: spot.end.x, z: spot.end.y, yaw: spot.yaw, visible: true, dt: 1 / 20 };
    const turn = new T.Quaternion();
    let bend = 0, back = -99, flare = 0;
    for (let i = 0; i <= 560; i++) {
      avatar.update({ ...opts, life: { ...spot, choreography: true, weight: 1, t: i / 20 } });
      if (i < 48) continue;   // still reaching in
      root.updateMatrixWorld(true);
      const fingers = new T.Vector3(0, 1, 0).applyQuaternion(bone('palm' + side).getWorldQuaternion(turn));
      bend = Math.max(bend, at('palm' + side).sub(at('lowerarm' + side)).angleTo(fingers) * 180 / Math.PI);
      if (side === 'r') flare = Math.max(flare, root.worldToLocal(at('lowerarmr')).x - root.worldToLocal(at('upperarmr')).x);
      if (id === 'coffee' && side === 'l') flare = Math.max(flare, root.worldToLocal(at('upperarml')).x - root.worldToLocal(at('lowerarml')).x);
      back = Math.max(back, root.worldToLocal(at('lowerarm' + side)).z - root.worldToLocal(at('upperarm' + side)).z);
    }
    avatar.update({ ...opts, life: null });
    assert.ok(bend < maxBend, `wrist bent ${bend.toFixed(0)} degrees`);
    if (id === 'feed' && side === 'r') assert.ok(flare < 12, "outward elbow travel " + flare);
    if (id === 'coffee' && side === 'l') assert.ok(flare < 14, 'support elbow ' + flare);
    assert.ok(back < maxBack, `elbow ${back.toFixed(1)} cm behind the shoulder`);
  });

test('4C cook: no joint pops from one 1/30 s step to the next', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const root = avatar.root, spot = station('cook', items, nav, nav.spawn());
  const opts = { x: spot.end.x, z: spot.end.y, yaw: spot.yaw, visible: true, dt: 1 / 30 };
  let last, jump = 0;
  for (let i = 0; i <= 900; i++) {
    avatar.update({ ...opts, life: { ...spot, choreography: true, weight: 1, t: i / 30 } });
    root.updateMatrixWorld(true);
    const now = ['lowerarml', 'palml', 'lowerarmr', 'palmr'].map((name) => root.worldToLocal(bone(name).getWorldPosition(new T.Vector3())));
    if (i > 30) jump = Math.max(jump, ...now.map((p, j) => p.distanceTo(last[j])));
    last = now;
  }
  avatar.update({ ...opts, life: null });
  assert.ok(jump < 4, `a joint moved ${jump.toFixed(1)} cm in one step`);
});

test('4C coffee and brushing: left elbow does not snap during repeated cycles', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const elbow = bone('lowerarml');
  const jumps = {};
  for (const [id, seconds, limit] of [['brush', 13, 4], ['coffee', 20, 3.6]]) {
    const spot = station(id, items, nav, nav.spawn());
    const opts = { x: spot.end.x, z: spot.end.y, yaw: spot.yaw, visible: true, dt: 1 / 60 };
    let last = null;
    let jump = 0;
    let at = 0;
    for (let i = 0; i <= seconds * 60; i++) {
      const t = i / 60;
      avatar.update({ ...opts, life: { ...spot, id, choreography: true, weight: 1, t } });
      const now = elbow.getWorldPosition(new T.Vector3());
      if (last) {
        const distance = now.distanceTo(last);
        if (distance > jump) { jump = distance; at = t; }
      }
      last = now;
    }
    jumps[id] = { jump, at };
    avatar.update({ ...opts, life: null });
    assert.ok(jump < limit, `${id} left elbow moved ${jump.toFixed(2)} cm at ${at.toFixed(2)} s`);
  }
  console.log(jumps);
});

test('drink: right elbow eases out of the final reach', { skip }, async t => {
  const { avatar, THREE: T, bone } = await load();
  const spot = station('drink', items, nav, nav.spawn());
  const elbow = bone('lowerarmr'), now = new T.Vector3(), prior = new T.Vector3();
  let max = 0, at = 0;
  for (let frame = 0; frame <= 18 * 60; frame++) {
    const seconds = frame / 60;
    avatar.update({ x: spot.end.x, z: spot.end.y, yaw: spot.yaw, visible: true, dt: 1/60,
      life: { ...spot, id:'drink', choreography:true, weight:1, t:seconds } });
    elbow.getWorldPosition(now);
    if (seconds >= 0.1 && now.distanceTo(prior) > max) { max = now.distanceTo(prior); at = seconds; }
    prior.copy(now);
  }
  t.diagnostic('drink: '+max+' cm at '+at+' s');
  assert.ok(max > 0 && max < 3);
});
