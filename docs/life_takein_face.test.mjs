import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

test('the first hanger passes beside the face on the way down', {
  skip: !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE),
}, async t => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const a = station('takein', model.furniture, nav, nav.spawn()), stop = a.stops[0];
  const { avatar, bone, THREE: T } = await load();
  const v = () => new T.Vector3(), last = {};
  let clearance = Infinity, step = 0;
  for (let i = 0; i <= 186; i++) {
    const time = i / 60;
    avatar.update({ x: stop.end.x, z: stop.end.y, yaw: stop.yaw, visible: true, dt: 1 / 60,
      life: { ...a, id: 'takein', choreography: true, leg: 0, t: stop.at + time, weight: 1 } });
    if (i === 2) await new Promise(resolve => setTimeout(resolve, 150));
    if (time < 1.4) continue;
    for (const side of ['l', 'r']) {
      const p = bone('palm' + side).getWorldPosition(v());
      if (last[side]) step = Math.max(step, p.distanceTo(last[side]));
      last[side] = p;
    }
    if (time < 1.9 || time > 2.35) continue;
    const head = bone('head').getWorldPosition(v());
    const right = v().set(1, 0, 0).applyQuaternion(avatar.root.quaternion);
    const hanger = avatar.root.getObjectByName('wash-0').getWorldPosition(v());
    clearance = Math.min(clearance, hanger.sub(head).dot(right));
  }
  t.diagnostic('lateral clearance ' + clearance.toFixed(2) + ' cm, wrist step ' + step.toFixed(2) + ' cm');
  assert.ok(clearance >= 20, 'hanger passes to the side of his face');
  assert.ok(step <= 8, 'wrist step');
});
