import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { applyKitchenPhoto } from './kitchen_photo.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('the sleeve keeps its shape at a bent elbow and a turned wrist, and the seat does when he sits', { skip }, async t => {
  const { avatar, THREE, bone } = await load();
  avatar.hide(); t.after(() => avatar.hide());
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture);
  const mesh = avatar.root.getObjectByName('outfit-baked');
  let time = 0;
  const hold = id => {
    avatar.hide();
    const p = station(id, model.furniture, nav, nav.spawn());
    const life = { ...p, id, weight: 1, choreography: true, t: 0 };
    for (let f = -40; f <= 150; f++) {
      life.t = Math.max(0, f / 30);
      avatar.update({ visible: true, dt: 1 / 30, time: time += 1 / 30, x: p.end.x, z: p.end.y, yaw: p.yaw || 0, seated: !!p.seat, life });
    }
    avatar.root.updateMatrixWorld(true);
  };
  // Narrowest ring of a tube, as a share of its own width before it is posed.
  const narrowest = (name, from, to) => {
    const part = mesh.userData.parts.find(p => p.name === name);
    const width = (ring, read) => {
      const points = Array.from({ length: 18 }, (_, j) => read(part.vertexStart + ring * 18 + j));
      const centre = points.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(18);
      return Math.min(...points.map(p => p.distanceTo(centre)));
    };
    let worst = 9;
    for (let ring = from; ring <= to; ring++) worst = Math.min(worst,
      width(ring, v => mesh.getVertexPosition(v, new THREE.Vector3()))
      / width(ring, v => new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, v)));
    return worst;
  };
  hold('eat');   // the chopstick arm is folded to 150 degrees (the sleeve shut to .24)
  assert.ok(narrowest('outfit-continuous-sleeve-r', 14, 20) > .7, 'elbow pinched');
  for (const side of ['l', 'r'])   // seated (.74)
    assert.ok(narrowest('outfit-continuous-trouser-' + side, 6, 12) > .85, 'seat collapsed');
  hold('wash');  // hands low and turned palm to palm (.77)
  assert.ok(narrowest('outfit-continuous-sleeve-r', 21, 25) > .88, 'forearm wrung');
  const third = bone('lowerarmr').children.find(n => n.name === 'forearm-twist-r-3');
  assert.ok(2 * Math.acos(Math.abs(third.quaternion.w)) < Math.PI * .8, 'forearm turned the long way round');
});
