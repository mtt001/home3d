import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('home stretch carries both shoulders and chest through the raise and return', { skip }, async () => {
  const { avatar, bone } = await load();
  const names = ['shoulderl', 'shoulderr', 'abdomen'];
  const start = [], top = [], end = [];
  const life = { id: 'stretch', weight: 1, choreography: true, t: 0 };
  for (let f = 0; f <= 419; f++) {
    life.t = f / 60;
    avatar.update({ visible: true, dt: 1 / 60, x: 0, z: 0, yaw: 0, life });
    const out = f === 0 ? start : f === 209 ? top : f === 419 ? end : null;
    if (out) for (const n of names) out.push(bone(n).quaternion.clone());
  }
  for (let i = 0; i < names.length; i++) {
    const rise = start[i].angleTo(top[i]) * 180 / Math.PI;
    const returned = start[i].angleTo(end[i]) * 180 / Math.PI;
    console.log(names[i], { rise, returned });
    assert.ok(rise > (i === 2 ? 4 : 5), names[i] + ' follows the raise');
    assert.ok(returned < 4, names[i] + ' returns');
  }
});

test('shared shoulder follow retains both feeding handle contacts', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const meal = { ...station('feed', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { feedShift } = await import('./life_feed_handles.js');
  const v = new T.Vector3(), p = new T.Vector3();
  const gaps = [0, 0];
  for (let f = 0; f <= 660; f++) {
    meal.t = f / 60;
    avatar.update({ visible: true, dt: 1 / 60, x: meal.end.x, z: meal.end.y, yaw: meal.yaw, life: meal });
    if (f < 144) continue;
    for (let i = 0; i < 2; i++) {
      const bar = avatar.root.getObjectByName('life-feed-grip-' + i);
      const [x, z] = feedShift[i];
      const goal = bar.parent.localToWorld(v.set((i ? 7 : -7) + x, 0, z));
      gaps[i] = Math.max(gaps[i], goal.distanceTo(bone(i ? 'palmr' : 'palml').getWorldPosition(p)));
    }
  }
  console.log('handle contact gaps cm', gaps);
  assert.ok(gaps.every(g => g < .3), JSON.stringify(gaps));
});
