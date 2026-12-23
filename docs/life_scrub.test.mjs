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
  let palm, left;
  root.traverse((o) => {
    if (o.isBone && /^palm\.?r$/i.test(o.name)) palm = o;
    if (o.isBone && /^palm\.?l$/i.test(o.name)) left = o;
  });
  // The whole 14 s loop, from the first frame.
  const problems = [];
  let dryPlate, rinsingPlate;
  let near = 0, high = 0, reach = 0;
  for (let i = 0; i <= 140; i++) {
    const t = i / 10;
    for (let j = 0; j < 2; j++) avatar.update({ ...pos, life: { ...wash, choreography: true, weight: 1, t } });
    const sponge = root.getObjectByName('life-sponge'), plate = root.getObjectByName('life-wash-plate');
    const disc = plate.children[0];
    disc.updateWorldMatrix(true, false);
    sponge.updateWorldMatrix(true, false);
    sponge.geometry.computeBoundingBox();
    const centre = sponge.localToWorld(sponge.geometry.boundingBox.getCenter(new T.Vector3()));
    const at = disc.worldToLocal(centre.clone());
    let middle;
    palm.traverse((o) => { if (o.isBone && /^middlehand/i.test(o.name)) middle = o; });
    const hand = local(palm).lerp(local(middle), 0.6);
    near = Math.max(near, Math.hypot(at.x, at.z));
    high = Math.max(high, Math.abs(at.y - 1));
    reach = Math.max(reach, hand.distanceTo(root.worldToLocal(centre.clone())));
    if (!plate.visible || plate.scale.x < 0.99) problems.push(`t=${t}: plate not held out`);
    const face = new T.Vector3(0, 0, -1)
      .applyQuaternion(palm.getWorldQuaternion(new T.Quaternion()))
      .applyQuaternion(root.getWorldQuaternion(new T.Quaternion()).invert());
    if (face.y > -0.95) problems.push(`t=${t}: palm not down`);
    // The left hand stays under its plate.
    // Its fingers carry the plate without poking up through the face.
    const skin = root.getObjectByName('outfit-baked'), v = new T.Vector3();
    let poke = 0;
    for (const part of skin.userData.parts.filter((p) => /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-l/.test(p.name)))
      for (let j = 0; j < part.vertexCount; j++) {
        disc.worldToLocal(skin.localToWorld(skin.getVertexPosition(part.vertexStart + j, v)));
        if (Math.hypot(v.x, v.z) < 11 && v.y > -1) poke = Math.max(poke, v.y - 1);
      }
    if (poke > 0.1) problems.push(`t=${t}: left fingers come ${poke.toFixed(1)} cm through the plate`);
    const under = local(left), middleOfPlate = local(disc);
    if (i === 20) dryPlate = middleOfPlate;
    if (i === 70) rinsingPlate = middleOfPlate;
    if (under.y > middleOfPlate.y - 1 || Math.hypot(under.x - middleOfPlate.x, under.z - middleOfPlate.z) > 11)
      problems.push(`t=${t}: left hand ${under.toArray()} plate ${middleOfPlate.toArray()}`);
    const stream = root.getObjectByName('life-rinse-stream');
    if (local(stream).y + 12 * stream.scale.y >= wash.focus.h + 20) problems.push(`t=${t}: stream above the spout`);
  }
  assert.deepEqual(problems.slice(0, 5), []);
  assert.ok(dryPlate.z - rinsingPlate.z > 2, `plate should move forward under the tap: ${dryPlate.z} → ${rinsingPlate.z}`);
  assert.ok(near < 11, `sponge leaves the plate: ${near}`);
  assert.ok(high < 3, `sponge centre leaves the face: ${high}`);
  assert.ok(reach < 6, `sponge leaves the palm: ${reach}`);
  avatar.update({ ...pos, life: null });
});
