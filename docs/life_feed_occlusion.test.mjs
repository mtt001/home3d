import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { createNav } from './fpv_nav.js';
import { createSightline } from './fpv_orbit.js';
import { direct, station, streamTargets } from './owner_life.js';

test('stream sightlines are local to fully blended feeding and can be turned off', async () => {
  const pose = { id: 'feed', t: 4, weight: 1, yaw: 0 };
  for (const change of [{ id: 'read' }, { t: 2.8 }, { t: 10.9 }, { weight: 0.5 }, { yaw: NaN }])
    assert.equal(streamTargets({ ...pose, ...change }), null);
  const old = globalThis.location;
  try {
    for (const option of ['lifeStreamView', 'lifeServe', 'lifePourView']) {
      globalThis.location = { search: '?' + option + '=off' };
      const mod = await import('./owner_life.js?' + option);
      assert.equal(mod.streamTargets(pose), null);
    }
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
for (const height of [12, 60]) test(`4C: ${height} cm towel clears both kibble streams and restores its original materials`, { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const meal = station('feed', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T } = await load();
  const gate = meal.focus;
  const group = new T.Group();
  group.position.set(gate.x, 0, gate.y);
  group.rotation.y = -gate.angle;
  // Two folds of the rail towel in the 4C doggate builder in index.html.
  const rail = gate.d / 2 - 4;
  for (const [z, y, h, d] of [[rail, gate.h - 0.5, 1.5, 14], [rail + 6, gate.h - height / 2, height, 1.5]]) {
    const fold = new T.Mesh(new T.BoxGeometry(28, h, d), new T.MeshLambertMaterial());
    fold.position.set(5, y, z);
    group.add(fold);
  }
  group.updateMatrixWorld();
  const originals = group.children.map(o => o.material);
  const camera = new T.PerspectiveCamera(73, 4 / 3, 2, 1000);
  const sight = createSightline(T, camera);
  const origin = new T.Vector3(meal.end.x, 0, meal.end.y);
  const targets = [new T.Vector3(), new T.Vector3()];
  const ray = new T.Raycaster(), point = new T.Vector3(), matrix = new T.Matrix4();
  const crossing = [0, 0], opaque = [0, 0];
  const dt = 1 / 60;
  for (let frame = 0; frame < 720; frame++) {
    const t = frame * dt;
    const life = { ...meal, t, weight: 1, choreography: true };
    avatar.update({ visible: true, dt, x: origin.x, z: origin.z, yaw: meal.yaw, life });
    const view = direct({ dx: 0, dz: 100, y: 150, targetY: 80 }, meal.end, model.walls, life);
    camera.position.set(origin.x + view.dx, view.y, origin.z + view.dz);
    sight.update(group.children, origin, { dt, targets: streamTargets(life, origin, targets) ?? [] });
    const grains = avatar.root.getObjectByName('life-feed-grains');
    for (let i = 0; i < grains.count; i++) {
      grains.getMatrixAt(i, matrix);
      grains.parent.localToWorld(point.setFromMatrixPosition(matrix));
      if (point.y < 18) continue;
      ray.far = point.distanceTo(camera.position);
      ray.set(camera.position, point.sub(camera.position).normalize());
      const hits = ray.intersectObjects(group.children, false);
      if (!hits.length) continue;
      const j = Number(t > 8);
      crossing[j]++;
      if (hits.some(hit => hit.object.material.opacity > 0.27)) opaque[j]++;
    }
  }
  console.log({ crossing, opaque });
  // The real 12 cm fold clears the lowered stream; the longer synthetic
  // fold exercises fading when a ray actually intersects the towel.
  if (height === 60) assert.ok(crossing.every(n => n > 150));
  else assert.deepEqual(crossing, [0, 0]);
  assert.deepEqual(opaque, [0, 0]);
  group.children.forEach((mesh, i) => {
    assert.equal(mesh.material, originals[i]);
    assert.equal(mesh.material.opacity, 1);
  });
});
