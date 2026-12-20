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
