import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDogBrain } from './dog_brain.js';
import { makeDogRig } from './dog_rig.js';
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

test('lifeFeedWatch opt-out keeps the original sit and eat sequence without forcing a view target', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeFeedWatch=off' };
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
    }
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});
