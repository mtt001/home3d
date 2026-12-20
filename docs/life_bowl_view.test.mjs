import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { createNav } from './fpv_nav.js';
import { direct, station } from './owner_life.js';
import { makeDogRig } from './dog_rig.js';
import { makeDogBrain } from './dog_brain.js';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const meal = station('feed', model.furniture, nav, nav.spawn());
const walls = [...model.walls, ...model.openings.filter(o => ['window', 'pier', 'tvwall'].includes(o.type))];
const normal = { dx: 0, dz: 100, y: 150, targetY: 80 };
const pose = { ...meal, weight: 1, choreography: true };
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('one continuous bowl shot per serving in live and replay mode, with wall and motion fallbacks', async () => {
  const old = globalThis.location;
  let legacy;
  try {
    globalThis.location = { search: '?lifeBowlView=off' };
    legacy = (await import('./owner_life.js?legacyBowl')).direct;
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
  for (const replaying of [true, false]) {
    let prev;
    for (let frame = 0; frame < 42 * 60; frame++) {
      const t = frame / 60;
      const life = { ...pose, replaying, t };
      const args = [normal, meal.end, walls, life];
      const view = direct(...args);
      if (frame % 840 < 660) {
        assert.deepEqual(view, legacy(...args));
        prev = null;
      } else {
        assert.ok(Math.hypot(view.dx, view.dz) < 48);
        if (prev) assert.ok(Math.hypot(view.dx - prev.dx, view.dz - prev.dz, view.y - prev.y) < 0.05);
        prev = view;
      }
    }
  }
  const life = { ...pose, t: 12, yaw: 0 };
  const wall = [{ x0: -100, y0: -30, x1: 100, y1: -30, t: 12 }];
  const args = [normal, { x: 0, y: 0 }, wall, life];
  assert.deepEqual(direct(...args), legacy(...args));
  assert.deepEqual(direct(normal, meal.end, walls, life, true), legacy(normal, meal.end, walls, life, true));
});

test('iPad 4C: both heads and bowls stay in frame clear of the owner’s shins', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const brain = makeDogBrain(model, structuredClone(model.furniture));
  const owner = { id: 'feed', ...meal.end, yaw: meal.yaw };
  brain.setLivingRoom({ life: true, needs: true, ownerActivity: owner });
  const dogs = model.furniture.filter(item => item.category === 'dog').map(item => makeDogRig(T, item));
  const camera = new T.PerspectiveCamera(73, 1376 / 1032, 2, 1000);
  const ray = new T.Ray(), pt = new T.Vector3(), ndc = new T.Vector3();
  const legs = ['l', 'r'].map(side => [bone('lowerleg' + side), bone('foot' + side)]);
  const dt = 1 / 20;
  let edge = 0, gap = Infinity;
  for (let frame = 0; frame < 280; frame++) {
    owner.t = frame * dt;
    const life = { ...pose, t: owner.t, replaying: true };
    avatar.update({ visible: true, dt, life, x: owner.x, z: owner.y, yaw: owner.yaw });
    const { x, z } = avatar.root.position;
    const v = direct(normal, { x, y: z }, walls, life);
    camera.position.set(x + v.dx, v.y, z + v.dz);
    camera.lookAt(x + v.targetX, v.targetY, z + v.targetZ);
    camera.updateMatrixWorld();
    brain.update(dt);
    dogs.forEach((dog, j) => {
      const p = brain.poses[j], f = p.focus;
      dog.update(dt, { ...p, viewTarget: f ? { x: f.x, z: f.y, y: f.height } : camera.position });
      if (frame < 220) return;
      const bowl = avatar.root.getObjectByName('life-serving-' + j).parent;
      const head = dog.root.getObjectByName('head');
      for (const target of [head, bowl]) {
        target.localToWorld(pt.set(0, target === bowl ? 14 : 0, 0));
        ndc.copy(pt).project(camera);
        assert.ok(Math.abs(ndc.z) < 1);
        edge = Math.max(edge, Math.abs(ndc.x), Math.abs(ndc.y));
        ray.origin.copy(camera.position);
        ray.direction.subVectors(pt, ray.origin).normalize();
        for (const [knee, foot] of legs) {
          const d = ray.distanceSqToSegment(knee.getWorldPosition(new T.Vector3()), foot.getWorldPosition(new T.Vector3()));
          gap = Math.min(gap, Math.sqrt(d));
        }
      }
    });
  }
  console.log({ edge, gap });
  assert.ok(edge < 0.85 && gap > 9);
});

test('4C wide shot: palms, dispenser and spout clear the torso during both pours', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const camera = new T.PerspectiveCamera(73, 1376 / 1032, 2, 1000);
  const pt = new T.Vector3(), ndc = new T.Vector3(), ray = new T.Ray();
  const hips = bone('hips'), neck = bone('neck');
  let clearance = Infinity, edge = 0;
  for (let frame = 0; frame < 220; frame++) {
    const t = frame / 20;
    const life = { ...pose, t, replaying: true };
    avatar.update({ visible: true, dt: 1 / 20, life, x: meal.end.x, z: meal.end.y, yaw: meal.yaw });
    if (!(t >= 3.6 && t <= 5.4 || t >= 8.6 && t <= 10.4)) continue;
    const { x, z } = avatar.root.position;
    const view = direct(normal, { x, y: z }, walls, life);
    camera.position.set(x + view.dx, view.y, z + view.dz);
    camera.lookAt(x + view.targetX, view.targetY, z + view.targetZ);
    camera.updateMatrixWorld();
    const a = hips.getWorldPosition(new T.Vector3()), b = neck.getWorldPosition(new T.Vector3());
    for (const part of [bone('palml'), bone('palmr'), avatar.root.getObjectByName('life-feed-vessel'),
      avatar.root.getObjectByName('life-feed-spout')]) {
      part.getWorldPosition(pt);
      ray.origin.copy(camera.position);
      ray.direction.subVectors(pt, ray.origin).normalize();
      // Ignore the part of the camera ray beyond the prop.
      const near = new T.Vector3();
      const d = ray.distanceSqToSegment(a, b, near);
      if (near.distanceToSquared(ray.origin) <= pt.distanceToSquared(ray.origin))
        clearance = Math.min(clearance, Math.sqrt(d));
      else clearance = Math.min(clearance, new T.Line3(a, b).closestPointToPoint(pt, true, near).distanceTo(pt));
    }
    for (const target of [bone('head'), ...['0', '1'].map(j => avatar.root.getObjectByName('life-serving-' + j))]) {
      target.getWorldPosition(ndc).project(camera);
      edge = Math.max(edge, Math.abs(ndc.x), Math.abs(ndc.y));
    }
  }
  console.log({ clearance, edge });
  assert.ok(clearance > 14 && edge < 0.9);
});

test('wide feed view holds through reel cuts, preserves the bowl cut and yields to walls', async () => {
  const old = globalThis.location;
  let previous;
  try {
    globalThis.location = { search: '?lifePourView=off' };
    previous = (await import('./owner_life.js?previousPour')).direct;
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
  const first = direct(normal, meal.end, walls, { ...pose, t: 4 });
  for (const replaying of [true, false]) {
    for (const t of [2.39, 2.4, 4.6, 5, 6.4, 8.8, 10.99, 11, 13.99, 18, 22.5]) {
      const args = [normal, meal.end, walls, { ...pose, replaying, t }];
      assert.deepEqual(direct(...args), t % 14 < 11 ? first : previous(...args));
      assert.deepEqual(direct(...args, true), first);
    }
  }
  const wall = [{ x0: -100, y0: -60, x1: 100, y1: -60, t: 12 }];
  const args = [normal, { x: 0, y: 0 }, wall, { ...pose, yaw: 0, t: 4 }];
  assert.deepEqual(direct(...args), previous(...args));
});

test('the after-meal two-shot follows the feeding clock and yields to motion settings and walls', async () => {
  const shot = (t, replaying = false, still = false) =>
    direct(normal, meal.end, walls, { ...pose, t, replaying }, still);
  const wide = shot(4);
  for (const start of [14, 28, 42]) {
    let last;
    for (let frame = 0; frame < 138; frame++) {
      const t = start + frame / 60;
      const view = shot(t);
      assert.deepEqual(view, shot(t, true));
      assert.deepEqual(shot(t, true, true), wide);
      assert.deepEqual(shot(frame / 60), wide);
      assert.ok(Math.hypot(view.dx, view.dz) < 68);
      if (last) {
        assert.equal(view.y, last.y);
        assert.ok(view.targetY >= last.targetY && view.targetY - last.targetY < 0.08);
      }
      last = view;
    }
    assert.deepEqual(shot(start + 2.31), wide);
  }
  const old = globalThis.location;
  try {
    for (const key of ['lifeAfterMealView', 'lifeAfterMeal', 'lifeGateView', 'lifeFeedWatch']) {
      globalThis.location = { search: '?' + key + '=off' };
      const legacy = (await import('./owner_life.js?' + key)).direct;
      assert.deepEqual(legacy(normal, meal.end, walls, { ...pose, t: 15 }), wide);
      const wall = [{ x0: -100, y0: -32, x1: 100, y1: -32, t: 12 }];
      const args = [normal, { x: 0, y: 0 }, wall, { ...pose, yaw: 0, t: 15 }];
      assert.deepEqual(direct(...args), legacy(...args));
    }
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test('4C iPad: both dogs’ eyes and noses stay framed through the staggered sit', { skip }, async () => {
  const { THREE: T } = await load();
  const brain = makeDogBrain(model, structuredClone(model.furniture));
  const owner = { id: 'feed', ...meal.end, yaw: meal.yaw };
  brain.setLivingRoom({ life: true, needs: true, ownerActivity: owner });
  const dogs = model.furniture.filter(item => item.category === 'dog').map(item => makeDogRig(T, item));
  const camera = new T.PerspectiveCamera(73, 1376 / 1032, 2, 1000);
  const point = new T.Vector3();
  let edge = 0;
  for (let frame = 0; frame < 326; frame++) {
    owner.t = frame / 20;
    brain.update(0.05);
    const view = direct(normal, meal.end, walls, { ...pose, t: owner.t });
    camera.position.set(owner.x + view.dx, view.y, owner.y + view.dz);
    camera.lookAt(owner.x + view.targetX, view.targetY, owner.y + view.targetZ);
    camera.updateMatrixWorld();
    dogs.forEach((dog, j) => {
      const p = brain.poses[j], f = p.focus;
      dog.update(0.05, { ...p, viewTarget: f ? { x: f.x, y: f.height, z: f.y } : camera.position });
      if (frame < 280) return;
      const head = dog.root.getObjectByName('head');
      const mesh = head.children.find(o => o.userData.mergedRanges?.['glossy-eye-1']);
      mesh.updateWorldMatrix(true, false);
      for (const name of ['glossy-eye-1', 'glossy-eye--1', 'leather-nose']) {
        const [start, end] = mesh.userData.mergedRanges[name];
        for (let i = start; i < end; i++) {
          point.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld).project(camera);
          assert.ok(Math.abs(point.z) < 1);
          edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y));
        }
      }
    });
  }
  console.log({ afterMealEdge: edge });
  assert.ok(edge < 0.85);
});
