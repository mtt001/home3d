// The feeding jar's left wrist and elbow over whole cycles on the real rig (2026-12-23).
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
const LIMITS = [['feed', 'l', 44, 17]];

for (const [id, side, maxBend, maxBack] of LIMITS)
  test(`4C ${id}: left wrist in line, elbow not thrown back`, { skip }, async () => {
    const { avatar, THREE: T, bone } = await load();
    const root = avatar.root, at = (name) => bone(name).getWorldPosition(new T.Vector3());
    const spot = station(id, items, nav, nav.spawn());
    const opts = { x: spot.end.x, z: spot.end.y, yaw: spot.yaw, visible: true, dt: 1 / 20 };
    const turn = new T.Quaternion();
    let bend = 0, back = -99;
    for (let i = 0; i <= 560; i++) {
      avatar.update({ ...opts, life: { ...spot, choreography: true, weight: 1, t: i / 20 } });
      if (i < 48) continue;   // still reaching in
      root.updateMatrixWorld(true);
      const fingers = new T.Vector3(0, 1, 0).applyQuaternion(bone('palm' + side).getWorldQuaternion(turn));
      bend = Math.max(bend, at('palm' + side).sub(at('lowerarm' + side)).angleTo(fingers) * 180 / Math.PI);
      back = Math.max(back, root.worldToLocal(at('lowerarm' + side)).z - root.worldToLocal(at('upperarm' + side)).z);
    }
    avatar.update({ ...opts, life: null });
    assert.ok(bend < maxBend, `wrist bent ${bend.toFixed(0)} degrees`);
    assert.ok(back < maxBack, `elbow ${back.toFixed(1)} cm behind the shoulder`);
  });
