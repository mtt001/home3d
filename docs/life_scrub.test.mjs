// Washing up (2026-12-22): the sponge is under the palm on the plate, and water leaves the faucet.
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
const wash = station('wash', items, nav, nav.spawn());

test('real 4C washing up: palm down, sponge between palm and plate, stream from the spout', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  const root = avatar.root;
  const pos = { x: wash.end.x, z: wash.end.y, yaw: wash.yaw, visible: true, dt: 1 / 60 };
  const local = (o) => root.worldToLocal(o.getWorldPosition(new T.Vector3()));
  let palm;
  root.traverse((o) => { if (o.isBone && /^palm\.?r$/i.test(o.name)) palm = o; });
  for (const t of [5, 6, 7, 8, 9, 10, 11, 12]) {
    for (let i = 0; i < 4; i++) avatar.update({ ...pos, life: { ...wash, choreography: true, weight: 1, t } });
    const face = new T.Vector3(0, 0, -1)
      .applyQuaternion(palm.getWorldQuaternion(new T.Quaternion()))
      .applyQuaternion(root.getWorldQuaternion(new T.Quaternion()).invert());
    assert.ok(face.y < -0.95, `t=${t}: palm faces ${face.toArray()}`);
    const sponge = root.getObjectByName('life-sponge');
    // A point in the middle of the palm face lies on the sponge.
    let middle;
    palm.traverse((o) => { if (o.isBone && /^middlehand/i.test(o.name)) middle = o; });
    const centre = local(palm).lerp(local(middle), 0.6);
    sponge.updateWorldMatrix(true, false);
    const onSponge = sponge.worldToLocal(root.localToWorld(centre.clone()));
    assert.ok(Math.abs(onSponge.x) < 6 && Math.abs(onSponge.z) < 3 && onSponge.y > 0, `t=${t}: palm ${onSponge.toArray()}`);
    const disc = root.getObjectByName('life-wash-plate').children[0];
    disc.updateWorldMatrix(true, false);
    const at = disc.worldToLocal(sponge.getWorldPosition(new T.Vector3()));
    assert.ok(Math.hypot(at.x, at.z) < 9, `t=${t}: sponge left the plate`);
    assert.ok(at.y > 0.5 && at.y - 1.6 - 1 < 2.5, `t=${t}: sponge is not resting on the plate: ${at.y}`);
    const stream = root.getObjectByName('life-rinse-stream');
    const top = local(stream).y + 12 * stream.scale.y;
    assert.ok(top < wash.focus.h + 20, `stream starts above the spout: ${top}`);
  }
  avatar.update({ ...pos, life: null });
});
