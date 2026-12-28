import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

test('the phone elbow hangs beside the ribs', {
  skip: !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE),
}, async t => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const a = station('phone', model.furniture, nav, nav.spawn());
  const { avatar, bone, THREE: T } = await load();
  let inside = Infinity, outside = -Infinity, drop = Infinity, step = 0, last;
  const v = () => new T.Vector3();
  for (let i = 0; i <= 1500; i++) {
    const time = i / 60;
    avatar.update({ x: a.end.x, z: a.end.y, yaw: a.yaw, visible: true, dt: 1 / 60,
      life: { ...a, id: 'phone', choreography: true, t: time, weight: Math.min(1, time * 1.6) } });
    const wrist = bone('palmr').getWorldPosition(v());
    if (last) step = Math.max(step, wrist.distanceTo(last));
    last = wrist;
    if (time < 4 || time > 25) continue;
    const torso = bone('torso'), inverse = torso.matrixWorld.clone().invert();
    const scale = torso.getWorldScale(v());
    const local = name => bone(name).getWorldPosition(v()).applyMatrix4(inverse).multiply(scale);
    const elbow = local('lowerarmr'), shoulder = local('upperarmr');
    const offset = Math.abs(elbow.x) - 18;
    inside = Math.min(inside, offset);
    outside = Math.max(outside, offset);
    drop = Math.min(drop, shoulder.y - elbow.y);
  }
  t.diagnostic('elbow outside ribs ' + inside.toFixed(2) + ' to ' + outside.toFixed(2) +
    ' cm, drop ' + drop.toFixed(2) + ' cm, wrist step ' + step.toFixed(2) + ' cm');
  assert.ok(inside >= -1.5 && outside <= 2, 'elbow stays beside the ribs');
  assert.ok(drop >= 20, 'upper arm points down');
  assert.ok(step <= 8, 'wrist step');
});
