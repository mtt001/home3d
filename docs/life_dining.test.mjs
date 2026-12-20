import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { createLife, direct, station, storyAt } from './owner_life.js';
import { updateDining } from './life_dining.js';
import { load } from '../tools/motion_fixture.mjs';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const meal = station('feed', model.furniture, nav, nav.spawn());
const normal = { dx: 0, dz: 100, y: 150, targetY: 80 };
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('4C scheduler: only dogs eating at their bowls deplete them and qualify for the two-shot', { skip }, async t => {
  const { avatar } = await load();
  globalThis.window = { addEventListener() {} };
  globalThis.document = { createElement: () => ({ style: {} }) };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  for (const absent of [[], ['狗-1'], ['狗-2'], ['狗-1', '狗-2']]) {
    const brain = makeDogBrain(model, structuredClone(model.furniture));
    for (const id of absent) brain.pauseDog(id);
    const room = { life: true, needs: true, ownerActivity: null };
    brain.setLivingRoom(room);
    const life = createLife({
      host: { append() {}, dataset: {} }, begin: () => ({ ...meal, path: [] }), stop() {},
      select: storyAt, getMealDogs: () => brain.poses,
    });
    life.replay(4 * 3600000);
    let checked = false;
    for (let step = 0; step < 330; step++) {
      life.tick(0.05, true, false);
      const pose = life.pose;
      if (pose) room.ownerActivity = { id: 'feed', ...meal.end, yaw: meal.yaw, t: pose.t };
      brain.update(0.05);
      if (!pose) continue;
      if (Math.abs(pose.t - 13.95) < 0.01) {
        checked = true;
        avatar.update({ visible: true, dt: 0.05, life: pose, x: meal.end.x, z: meal.end.y, yaw: meal.yaw });
        for (const [j, id] of ['狗-1', '狗-2'].entries()) {
          const mound = avatar.root.getObjectByName('life-serving-' + j);
          assert.equal(mound.visible, absent.includes(id));
          assert.equal(pose.dining.eaten[j], absent.includes(id) ? 0 : 1);
        }
      }
      if (pose.t > 14 && pose.t < 16.3) {
        const shot = direct(normal, meal.end, model.walls, pose);
        assert.equal(Math.hypot(shot.dx, shot.dz) < 68, !absent.length);
      }
    }
    assert.ok(checked && life.pose.t > 15.5);
    life.reset();
    assert.equal(life.pose, null);
  }
});

test('missing a bite never causes a catch-up jump or a cut to a lone dog', () => {
  const pose = { ...meal };
  const dogs = [{ id: '狗-1', x: 560, y: 500 }, { id: '狗-2', x: 560, y: 440 }];
  for (const dog of dogs) Object.assign(dog, { playArrived: true, state: 'eat' });
  function step(t) {
    pose.t = t;
    updateDining(pose, dogs);
  }
  step(11.95);
  dogs[0].x -= 100;
  step(12.95);
  dogs[0].x += 100;
  step(13);
  assert.equal(pose.dining.eaten[0], 1 / 3);
  step(13.95);
  assert.ok(Math.abs(pose.dining.eaten[0] - 2 / 3) < 1e-6);
  step(14.1);
  assert.equal(pose.dining.pair, false);
  step(27.95);
  step(28.1);
  assert.equal(pose.dining.pair, true);
  dogs[1].playArrived = false;
  step(28.3);
  dogs[1].playArrived = true;
  step(28.6);
  assert.equal(pose.dining.pair, false);
});

test('lifeDining=off leaves the original timeline in charge', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeDining=off' };
    const legacy = await import('./life_dining.js?off');
    const pose = { ...meal, t: 13.9 };
    legacy.updateDining(pose, []);
    assert.equal(pose.dining, undefined);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test('a full bowl persists across missed meals and is eligible again after the dog returns', () => {
  const pose = { ...meal };
  const dogs = [{ id: '狗-1', x: 560, y: 500, playArrived: true, state: 'eat' }];
  for (let i = 0; i < 4; i++) {
    if (i === 2) dogs.push({ id: '狗-2', x: 560, y: 440, playArrived: true, state: 'eat' });
    pose.t = 14 * i;
    updateDining(pose, dogs);
    assert.deepEqual(pose.dining.remaining, i === 0 ? null : [0, i < 3 ? 1 : 0]);
    pose.t += 13.95;
    updateDining(pose, dogs);
  }
  pose.t = 0;
  updateDining(pose, dogs);
  assert.equal(pose.dining.remaining, null);
});

test('4C: preserve the full bowl, skip its lid and stream, and top up only missing grains', { skip }, async () => {
  const { avatar } = await load();
  const pose = { ...meal, weight: 1, choreography: true };
  const find = name => avatar.root.getObjectByName('life-' + name);
  function sample(t) {
    pose.t = t;
    avatar.update({ life: pose, visible: true, dt: 0.05, x: meal.end.x, z: meal.end.y, yaw: meal.yaw });
    return find('feed-stock').count;
  }
  for (const j of [0, 1]) {
    const remaining = [0, 0];
    remaining[j] = 1;
    pose.dining = { eaten: remaining.map(n => 1 - n) };
    sample(13.95);
    const points = () => find('feed-grains').instanceMatrix.array.slice(0, 42 * 16);
    const surface = points();
    pose.dining = { remaining, eaten: [0, 0] };
    sample(14);
    assert.deepEqual(points(), surface);
    for (const t of [3.6, 4.5, 5.5]) {
      assert.equal(sample(14 + t + 5 * j), j ? 86 : 172);
      assert.equal(find('feed-lid').parent.rotation.x, 0);
      assert.equal(Math.abs(find('feed-vessel').rotation.x), 0);
      assert.equal(find('feed-grains').count, 42 * (1 + j));
    }
    assert.equal(sample(24.95), 86);
    assert.equal(find('feed-grains').count, 84);
    remaining[j] = 2 / 3;
    assert.equal(sample(24.95), 57);
    assert.equal(find('feed-grains').count, 84);
    sample(14 + 3.75 + 5 * j);
    assert.ok(find('feed-lid').parent.rotation.x > Math.PI / 2);
    sample(14 + 5.5 + 5 * j);
    assert.equal(find('feed-lid').parent.rotation.x, 0);
  }
});

test('lifeRefill=off resets both bowls at the next serving', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeRefill=off' };
    const legacy = await import('./life_dining.js?noRefill');
    const pose = { ...meal, t: 13.95 };
    legacy.updateDining(pose, []);
    pose.t = 14.1;
    legacy.updateDining(pose, []);
    assert.equal(pose.dining.remaining, null);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test('use leftover stock first, including partial meals, and never reload for two full bowls', () => {
  const pose = { ...meal, t: 13.95 };
  updateDining(pose, []);
  assert.equal(pose.dining.loaded, 172);
  pose.t = 14;
  updateDining(pose, []);
  assert.equal(pose.dining.loaded, 0);
  assert.equal(pose.dining.reloaded, false);
  pose.t = 27.95;
  updateDining(pose, []);
  pose.dining.eaten = [1 / 3, 0];
  pose.t = 28;
  updateDining(pose, []);
  assert.equal(pose.dining.loaded, 172);
  assert.equal(pose.dining.reloaded, true);
  pose.t = 41.95;
  updateDining(pose, []);
  pose.dining.eaten = [1, 1 / 3];
  pose.t = 42;
  updateDining(pose, []);
  assert.equal(pose.dining.loaded, 143);
  assert.equal(pose.dining.reloaded, false);
  pose.t = 55.95;
  updateDining(pose, []);
  pose.dining.eaten = [1 / 3, 0];
  pose.t = 56;
  updateDining(pose, []);
  assert.equal(pose.dining.loaded, 172);
  assert.equal(pose.dining.reloaded, true);
});

test('a carried half jar stays visible, settles smoothly and empties at the active spout', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  const matrix = new T.Matrix4(), pos = new T.Vector3();
  const last = Array.from({ length: 86 }, () => new T.Vector3());
  for (const j of [0, 1]) {
    const pose = { ...meal, weight: 1, choreography: true };
    const dog = { id: j ? '狗-2' : '狗-1', x: 560, y: j ? 440 : 500, playArrived: true, state: 'eat' };
    // The first round fills both empty bowls. The second fills just one,
    // leaving half a jar for the third.
    pose.t = 13.95;
    updateDining(pose, [dog]);
    let count = 86, step = 0, gap = 0;
    for (let i = 1679; i <= 2340; i++) {
      pose.t = i / 60;
      updateDining(pose, [dog]);
      avatar.update({ life: pose, visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw });
      const stock = avatar.root.getObjectByName('life-feed-stock');
      const spout = avatar.root.getObjectByName('life-feed-spout');
      const released = Math.max(0, Math.min(86, Math.floor((pose.t - 28 - 3.61 - 5 * j) / 0.01625 + 1e-9) + 1));
      assert.equal(stock.count, 86 - released);
      assert.ok(stock.parent.children[0].material.opacity < 0.2);
      for (let k = stock.count; k < count; k++) gap = Math.max(gap, last[k].distanceTo(spout.position));
      count = stock.count;
      for (let k = 0; k < count; k++) {
        stock.getMatrixAt(k, matrix);
        pos.setFromMatrixPosition(matrix);
        if (i > 1679) step = Math.max(step, pos.distanceTo(last[k]));
        last[k].copy(pos);
      }
    }
    console.log({ carriedSide: j, step, gap });
    assert.ok(step < 2 && gap < 0.5);
    assert.equal(count, 0);
  }
});

test('lifeStock=off still remembers bowls while restoring the full-jar reset', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeStock=off' };
    const legacy = await import('./life_dining.js?stockOff');
    const pose = { ...meal, t: 13.95 };
    legacy.updateDining(pose, []);
    pose.t = 14;
    legacy.updateDining(pose, []);
    assert.deepEqual(pose.dining.remaining, [1, 1]);
    assert.equal(pose.dining.loaded, undefined);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});
