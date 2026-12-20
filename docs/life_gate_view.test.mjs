import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { createNav } from './fpv_nav.js';
import { direct, station } from './owner_life.js';
import { gateView, trackMeal } from './life_gate_view.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C feed-look and feed-sit clear only the faded foreground wire for this draw', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const meal = station('feed', model.furniture, nav, nav.spawn());
  const { THREE: T } = await load();
  const gate = meal.focus, front = gate.d / 2 - 4, half = gate.w / 2 - 4;
  const scene = new T.Scene(), owner = new T.Group(), base = new T.Group();
  scene.add(owner);
  owner.add(base);
  trackMeal(owner, base);
  const material = new T.MeshLambertMaterial({ transparent: true, opacity: 0.25, depthWrite: false });
  const group = new T.Group();
  group.position.set(gate.x, 0, gate.y);
  group.rotation.y = -gate.angle;
  scene.add(group);
  const rod = new T.BoxGeometry(2 * half, 0.45, 0.45).translate(0, 37, front);
  const wire = gateView(new T.Mesh(rod, material), front, half, gate.h);
  group.add(wire);
  scene.updateMatrixWorld();
  const camera = new T.PerspectiveCamera(82, 4 / 3, 2, 1000);
  const at = (r, y) => new T.Vector3(meal.end.x + Math.sin(meal.yaw) * r, y,
    meal.end.y - Math.cos(meal.yaw) * r);
  function draw() {
    const args = [null, scene, camera, rod, material];
    wire.onBeforeRender(...args);
    const opacity = material.opacity;
    wire.onAfterRender(...args);
    assert.equal(material.opacity, 0.25);
    assert.equal(material.depthWrite, false);
    return opacity;
  }
  camera.position.copy(at(56, 39));
  camera.lookAt(at(21, 28));
  camera.updateMatrixWorld();
  const ray = new T.Raycaster();
  ray.setFromCamera({ x: 0.12, y: -0.18 }, camera);
  const hit = ray.intersectObject(wire)[0];
  assert.ok(hit && hit.distance < 5 && Math.abs(hit.point.y - 37) < 0.23);
  assert.equal(draw(), 0);
  base.visible = false;
  assert.equal(draw(), 0.25);
  base.visible = true;
  camera.lookAt(at(90, 39));
  assert.equal(draw(), 0.25);
  camera.lookAt(at(21, 28));
  for (const radius of [46, 178]) {
    camera.position.copy(at(radius, 39));
    assert.equal(draw(), 0.25);
  }
  let previous = 0;
  for (let gap = 16; gap <= 24; gap += 0.25) {
    camera.position.copy(group.localToWorld(new T.Vector3(0, 39, front - gap)));
    const opacity = draw();
    assert.ok(opacity >= previous && opacity - previous < 0.013);
    previous = opacity;
  }
  assert.ok(previous > 0.249);
});

test('lifeGateView=off leaves render callbacks untouched', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeGateView=off' };
    const mod = await import('./life_gate_view.js?off');
    const mesh = {};
    assert.equal(mod.gateView(mesh), mesh);
    assert.deepEqual(mesh, {});
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test('a sightline through a grid opening cannot leave opaque bars across the two-shot', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const meal = station('feed', model.furniture, nav, nav.spawn());
  const gate = meal.focus;
  const { THREE: T } = await load();
  const scene = new T.Scene(), owner = new T.Group(), base = new T.Group();
  scene.add(owner);
  owner.add(base);
  trackMeal(owner, base);
  const material = new T.MeshLambertMaterial();
  const wire = gateView(new T.Mesh(new T.BoxGeometry(), material), gate.d / 2 - 4, gate.w / 2 - 4, gate.h);
  wire.position.set(gate.x, 0, gate.y);
  wire.rotation.y = -gate.angle;
  scene.add(wire);
  const camera = new T.PerspectiveCamera(73, 4 / 3, 2, 1000);
  for (const t of [13.95, 14, 14.75, 15.45, 16.25, 16.35, 18]) {
    const view = direct({ dx: 0, dz: 100, y: 150, targetY: 80 }, meal.end, model.walls,
      { ...meal, t, weight: 1 });
    const { x, y } = meal.end;
    camera.position.set(x + view.dx, view.y, y + view.dz);
    camera.lookAt(x + view.targetX, view.targetY, y + view.targetZ);
    const args = [null, scene, camera, wire.geometry, material];
    wire.onBeforeRender(...args);
    const writes = t < 14 || t >= 16.3;
    assert.equal(material.colorWrite, writes);
    assert.equal(material.depthWrite, writes);
    wire.onAfterRender(...args);
    assert.ok(material.colorWrite && material.depthWrite);
    assert.equal(material.opacity, 1);
  }
});
