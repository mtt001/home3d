import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { wokSteam } from './life_steam.js';
import { stir } from './life_story.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('4C: steam originates inside the pan and the previous plume stays aloft through a toss', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('cook', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const opts = { visible: true, dt: 1 / 60, x: life.end.x, z: life.end.y, yaw: life.yaw };
  const point = new T.Vector3(), last = point.clone();
  let maxStep = 0, drift = 0, height = 0;
  for (let i = 0; i < 900; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    const pan = avatar.root.getObjectByName('life-wok-0').parent;
    const cloud = avatar.root.getObjectByName('life-wok-steam');
    const { position, color } = cloud.geometry.attributes;
    assert.ok(cloud.isPoints && !cloud.material.depthWrite);
    assert.equal(cloud.material.opacity, 1);
    for (let j = 0; j < 3; j++) {
      pan.worldToLocal(cloud.localToWorld(point.fromBufferAttribute(position, j)));
      assert.ok(Math.hypot(point.x - 18, point.z + 18) < 11);
      assert.ok(point.y > 0 && point.y < 2);
      assert.equal(color.getW(j), 0);
      assert.equal(color.getW(color.count - 1 - j), 0);
    }
    cloud.localToWorld(point.fromBufferAttribute(position, Math.floor(position.count * 0.65)));
    if (i >= 360) maxStep = Math.max(maxStep, point.distanceTo(last));
    if (i === 423) height = point.y;
    if (i === 459) drift = Math.abs(point.y - height);
    last.copy(point);
  }
  console.log({ maxStep, drift });
  assert.ok(maxStep < 1.5 && drift < 3);
  avatar.update(opts);
  assert.equal(avatar.root.getObjectByName('life-wok-steam').parent.visible, false);
});

test('steam thickens after the catch and reconstructs the same strands on seek', { skip }, async () => {
  const { THREE: T } = await load();
  const group = new T.Group(), pan = new T.Group();
  group.add(pan);
  const update = wokSteam(T, pan);
  const cloud = group.getObjectByName('life-wok-steam');
  function sample(t) {
    const { lift } = stir(t);
    pan.position.set(-19, 101 + 7 * lift, -23 - 3 * lift);
    update(t, 0.75);
    const { color, position } = cloud.geometry.attributes;
    let density = 0;
    for (let i = 0; i < color.count; i++) density += color.getW(i);
    return { density, positions: position.array.slice() };
  }
  const calm = sample(7), steam = sample(8.55);
  assert.ok(steam.density > 1.15 * calm.density);
  assert.equal(cloud.material.opacity, 0.75);
  assert.equal(sample(0).density, 0);
  assert.deepEqual(sample(8.55), steam);
});

test('classic drops remain available without points support or with lifeSteam=off', async () => {
  assert.equal(wokSteam({}, null), null);
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeSteam=off' };
    const legacy = await import('./life_steam.js?off');
    assert.equal(legacy.wokSteam({ Points: true, DataTexture: true }, null), null);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test('steam widens smoothly with the visible span and resets on a close camera or zoom', { skip }, async () => {
  const { THREE: T } = await load();
  const group = new T.Group(), pan = new T.Group();
  group.add(pan);
  const update = wokSteam(T, pan);
  update(8.55, 0.7);
  const cloud = group.getObjectByName('life-wok-steam');
  const position = cloud.geometry.attributes.position;
  const center = new T.Vector3().fromBufferAttribute(position, Math.floor(position.count / 2));
  const camera = new T.PerspectiveCamera(90, 4 / 3, 2, 1000);
  function draw(depth, zoom = 1) {
    camera.position.copy(center);
    camera.position.z += depth;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    cloud.onBeforeRender(null, group, camera);
    assert.equal(cloud.material.opacity, 0.7);
    return cloud.material.size;
  }
  let previous = draw(30);
  assert.equal(previous, 19);
  for (let depth = 31; depth <= 130; depth++) {
    const size = draw(depth);
    assert.ok(size >= previous && size - previous < 0.21);
    previous = size;
  }
  assert.equal(previous, 24.5);
  assert.equal(draw(150, 3), 19);
  assert.equal(draw(200), 24.5);
  assert.equal(draw(50), 19);
  cloud.onBeforeRender(null, group, new T.OrthographicCamera());
  assert.equal(cloud.material.size, 19);
});

test('lifeWideSteam=off retains the original point size at a distance', { skip }, async () => {
  const { THREE: T } = await load();
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeWideSteam=off' };
    const legacy = await import('./life_steam.js?wideOff');
    const group = new T.Group(), pan = new T.Group();
    group.add(pan);
    legacy.wokSteam(T, pan)(8.55);
    const cloud = group.getObjectByName('life-wok-steam');
    const camera = new T.PerspectiveCamera(90, 4 / 3, 2, 1000);
    camera.position.z = 200;
    camera.updateMatrixWorld();
    cloud.onBeforeRender(null, group, camera);
    assert.equal(cloud.material.size, 19);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});
