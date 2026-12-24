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

test('no helper bone of the sleeves or trousers jumps in any activity', { skip }, async t => {
  const { avatar } = await load();
  avatar.hide(); t.after(() => avatar.hide());
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture);
  const helpers = [];
  avatar.root.traverse(n => { if (n.isBone && /forearm-twist|sleeve-elbow|trouser-knee|trouser-hip/.test(n.name)) helpers.push(n); });
  assert.equal(helpers.length, 12);
  let time = 0;
  const jumps = [];
  // Brushing turns the left hand past half a turn after 26 s, getting up the right one after 6 s.
  for (const id of 'brush fridge wash balcony feed coffee brew bowls water stretch eat desk cook read pad tv sleep wake music'.split(' ')) {
    avatar.hide();
    const p = station(id, model.furniture, nav, nav.spawn());
    const life = { ...p, id, weight: 1, choreography: true, t: 0 };
    let before;
    for (let f = -30; f <= 30 * 30; f++) {
      life.t = Math.max(0, f / 30);
      avatar.update({ visible: true, dt: 1 / 30, time: time += 1 / 30, x: p.end.x, z: p.end.y, yaw: p.yaw || 0, seated: !!p.seat, life });
      avatar.root.updateMatrixWorld(true);
      const now = helpers.map(b => b.quaternion.clone());
      if (f > 0) helpers.forEach((b, i) => {
        const turned = now[i].angleTo(before[i]) * 180 / Math.PI;
        if (turned > 25) jumps.push(`${id} ${b.name} ${turned.toFixed(0)} at ${(f / 30).toFixed(2)} s`);
      });
      before = now;
    }
  }
  assert.deepEqual(jumps, []);
});

test('the left sleeve does not roll over when eating is ended by another order', { skip }, async t => {
  const { avatar, bone } = await load();
  avatar.hide(); t.after(() => avatar.hide());
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture);
  const p = station('eat', model.furniture, nav, nav.spawn());
  const life = { ...p, id: 'eat', weight: 1, choreography: true, t: 0 };
  const sleeve = bone('lowerarml').children.find(n => n.name === 'forearm-twist-l-3');
  let time = 0, before, worst = 0;
  const step = () => { avatar.update({ visible: true, dt: 1 / 30, time: time += 1 / 30, x: p.end.x, z: p.end.y, yaw: p.yaw || 0, seated: !!p.seat, life });
    avatar.root.updateMatrixWorld(true); };
  for (let i = 0; i < 75; i++) { life.t = 8 + i / 30; step(); }
  for (let i = 1; i <= 12; i++) {
    before = sleeve.quaternion.clone(); life.weight = 1 - i / 12; life.t += 1 / 30; step();
    worst = Math.max(worst, sleeve.quaternion.angleTo(before) * 180 / Math.PI);
  }
  assert.ok(worst < 25, `the sleeve turned ${worst.toFixed(0)} degrees in one frame`);
});
