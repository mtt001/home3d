import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDogBrain } from './dog_brain.js';
import { makeDogRig, DOG_FINE } from './dog_rig.js';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test('waiting dogs follow the dispenser, check their own bowls and release attention to eat', { skip }, async () => {
  const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(m, () => m.furniture);
  const meal = station('feed', m.furniture, nav, nav.spawn());
  const owner = { id: 'feed', ...meal.end, yaw: meal.yaw };
  const room = { life: true, needs: true, ownerActivity: owner };
  const brain = makeDogBrain(m, structuredClone(m.furniture));
  brain.setLivingRoom(room);
  const { avatar, THREE: T } = await load();
  const rigs = m.furniture.filter((item) => item.category === 'dog').map((item) => makeDogRig(T, item));
  const dt = 1 / 60, v = new T.Vector3(), h = new T.Vector3();
  const last = [null, null];
  const angles = [[], []];
  for (let i = 0; i <= 720; i++) {
    owner.t = i * dt;
    brain.update(dt);
    avatar.update({
      visible: true, dt, x: owner.x, z: owner.y, yaw: owner.yaw,
      life: { ...meal, t: owner.t, weight: 1, choreography: true },
    });
    rigs.forEach((rig, j) => {
      const p = brain.poses[j], f = p.focus;
      rig.update(dt, { ...p, viewTarget: f && { x: f.x, z: f.y, y: f.height } });
      const head = rig.root.getObjectByName('head');
      const dir = head.localToWorld(v.set(1, 0, 0)).sub(head.getWorldPosition(h)).normalize();
      if (i >= 390 && i <= 648 && last[j]) assert.ok(last[j].angleTo(dir) < 0.09);
      last[j] = dir.clone();
      if ([318, 444, 588, 648].includes(i)) {
        const low = i === 648 || (i === 318 && j === 0) || (i === 588 && j === 1);
        const object = avatar.root.getObjectByName(low ? 'life-serving-' + j : 'life-feed-vessel');
        object.getWorldPosition(h);
        assert.ok(f && Math.hypot(f.x - h.x, f.y - h.z) < 0.3, 'look at the actual prop');
        assert.ok(Math.abs(f.height - (low ? 14 : h.y)) < 0.3);
        angles[j].push(dir.y);
      }
      if (i >= 666) {
        assert.equal(p.state, 'eat');
        assert.equal(f, undefined);
      }
    });
  }
  const [maji, sara] = angles;
  assert.ok(maji[0] < -0.08 && sara[0] > 0.08);
  assert.ok(maji[1] > 0.08 && sara[1] > 0.08);
  assert.ok(maji[2] > 0.08 && sara[2] < -0.08);
  assert.ok(maji[3] < 0 && sara[3] < 0);
  room.ownerActivity = null;
  brain.update(dt);
  assert.ok(brain.poses.every((p) => !p.focus && !brain.isPlaying(p.id)));
});

test('feeding opt-outs preserve the original sit and eat sequence without gaze or bites', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeFeedWatch=off&lifeFeedBites=off' };
    const { companions } = await import('./life_companions.js?noFoodFocus');
    const dog = { item: { id: '狗-1' }, index: 0, path: [], pathIndex: 0 };
    const family = companions(
      [dog],
      (key, point, speed, token) => (dog.play = token),
      () => { dog.play = null; },
      () => ({ point: { x: 0, y: 0 }, heading: 0 }),
    );
    for (const [t, state] of [[7, 'sit'], [12, 'eat']]) {
      family.step({ id: 'feed', t, x: 0, y: 0, yaw: 0 }, 2);
      const pose = { state: dog.state };
      family.pose(dog, pose, 1 / 60);
      assert.equal(pose.state, state);
      assert.equal(pose.focus, undefined);
      assert.ok(!pose.mealBite);
    }
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

for (const hz of [20, 60]) {
  test(`LIFE at ${hz} Hz: both muzzles take three bites at the falling food surface`, { skip }, async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const meal = station('feed', m.furniture, nav, nav.spawn());
    const owner = { id: 'feed', ...meal.end, yaw: meal.yaw };
    const room = { life: true, needs: true, ownerActivity: owner };
    const brain = makeDogBrain(m, structuredClone(m.furniture));
    brain.setLivingRoom(room);
    const { avatar, THREE: T } = await load();
    const dogs = m.furniture.filter((item) => item.category === 'dog');
    const rigs = dogs.map((item) => makeDogRig(T, item));
    const dt = 1 / hz;
    const results = dogs.map(() => ({ dips: [], lifts: [], min: Infinity, maxStep: 0 }));
    for (let i = 0; i < 14 * hz; i++) {
      owner.t = i * dt;
      brain.update(dt);
      avatar.update({
        visible: true, dt, x: owner.x, z: owner.y, yaw: owner.yaw,
        life: { ...meal, t: owner.t, weight: 1, choreography: true },
      });
      rigs.forEach((rig, j) => {
        const pose = brain.poses[j], f = pose.focus;
        rig.update(dt, { ...pose, viewTarget: f ? { x: f.x, z: f.y, y: f.height } : { x: 640, z: 470, y: 100 } });
        if (owner.t < 11.3) return;
        const head = rig.root.getObjectByName('head');
        const mound = avatar.root.getObjectByName('life-serving-' + j);
        const length = dogs[j].d * (j ? DOG_FINE.sara : DOG_FINE.maji).lengthK;
        // Sample the front lower lip relative to the ellipsoidal pile
        // plus the vertical radius of a pellet at the surface.
        const lip = head.localToWorld(new T.Vector3(length * 0.183, -dogs[j].h * 0.06, 0));
        const center = mound.getWorldPosition(new T.Vector3());
        const r = Math.hypot(lip.x - center.x, lip.z - center.z);
        const u = r / (8.6 * mound.scale.x);
        const gap = lip.y - center.y - 8.6 * mound.scale.y * Math.sqrt(Math.max(0, 1 - u * u)) - 0.76;
        const record = results[j];
        if (record.last) record.maxStep = Math.max(record.maxStep, record.last.angleTo(head.quaternion));
        record.last = head.quaternion.clone();
        if (!mound.visible) return;
        assert.ok(r < 6, 'lip stays inside bowl rim');
        record.min = Math.min(record.min, gap);
        if (gap < 1 && record.dips.length === record.lifts.length) record.dips.push(owner.t);
        if (gap > 3 && record.dips.length > record.lifts.length) record.lifts.push(owner.t);
      });
    }
    console.log(hz, results.map(({ dips, lifts, min, maxStep }) => ({ dips, lifts, min, maxStep })));
    for (const record of results) {
      assert.equal(record.dips.length, 3);
      assert.equal(record.lifts.length, 3);
      assert.ok(record.min > -0.8);
      assert.ok(record.maxStep * hz < 4);
    }
    assert.ok(results[1].lifts[0] > results[0].lifts[0]);
    room.ownerActivity = null;
    brain.update(dt);
    assert.ok(brain.poses.every((p) => !p.mealBite));
  });
}
