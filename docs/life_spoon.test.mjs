// Mixing the dogs' food (2026-12-22): the right hand holds the spoon and its tip reaches the bowl.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { applyKitchenPhoto } from './kitchen_photo.js';
import { SPOT, spotPlan } from './kitchen_coffee.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const items = applyKitchenPhoto(structuredClone(model.furniture));
const nav = createNav(model, () => items);
const mixing = station('bowls', items, nav, nav.spawn());

test('real 4C dog bowls: fingers wrap the wooden spoon and it stirs inside the bowl', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  const root = avatar.root;
  const pos = { x: mixing.end.x, z: mixing.end.y, yaw: mixing.yaw, visible: true, dt: 1 / 60 };
  const mesh = root.getObjectByName('outfit-baked');
  const pads = mesh.userData.parts.filter((p) => /^outfit-(hand-fingers|finger)-r/.test(p.name));
  const v = new T.Vector3();
  for (const [t, key] of [[7.5, 'bowlA'], [11.5, 'bowlB']]) {
    for (let i = 0; i < 4; i++) avatar.update({ ...pos, life: { ...mixing, choreography: true, weight: 1, t } });
    const shaft = root.getObjectByName('life-spoon-shaft');
    let touching = 0;
    for (const pad of pads) for (let j = 0; j < pad.vertexCount; j++) {
      shaft.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(pad.vertexStart + j, v)));
      if (Math.abs(v.y) < 7 && Math.hypot(v.x, v.z) - 1.25 < 0.6) touching++;
    }
    assert.ok(touching >= 12, `t=${t}: only ${touching} finger points reach the spoon`);
    const end = shaft.parent.localToWorld(new T.Vector3(0, -12.5, 0));
    const bowl = spotPlan(mixing.anchor, SPOT[key]);
    assert.ok(Math.hypot(end.x - bowl.x, end.z - bowl.y) < 8, `t=${t}: spoon misses the bowl`);
    assert.ok(end.y > mixing.height - 0.5 && end.y < mixing.height + 6, `t=${t}: spoon tip at ${end.y - mixing.height}`);
  }
  avatar.update({ ...pos, life: null });
});

test('real 4C dog bowls: the stirring wrist stays under 60 degrees', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const root = avatar.root;
  const at = (name) => bone(name).getWorldPosition(new T.Vector3());
  const opts = { x: mixing.end.x, z: mixing.end.y, yaw: mixing.yaw, visible: true, dt: 1 / 20 };
  let worst = 0;
  for (let i = 0; i <= 280; i++) {
    avatar.update({ ...opts, life: { ...mixing, choreography: true, t: i / 20, weight: 1 } });
    if (i < 30) continue;
    root.updateMatrixWorld(true);
    const palm = at('palmr');
    const fore = palm.clone().sub(at('lowerarmr'));
    worst = Math.max(worst, (fore.angleTo(at('middlehandr').sub(palm)) * 180) / Math.PI);
  }
  avatar.update({ ...opts, life: null });
  assert.ok(worst < 60, `right wrist bent ${Math.round(worst)} degrees`);
});
