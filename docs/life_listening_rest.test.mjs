import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { seatedPose } from './life_seated.js';

test('TV and music shift weight every 15–25 seconds', () => {
  for (const id of ['tv', 'music']) {
    const out = { footF: [0, 0], footS: [0, 0], footLift: [0, 0], handAt: [0, 0, 0] };
    let active = false, last, count = 0;
    for (let i = 0; i < 1800; i++) {
      const time = i / 10;
      seatedPose(id, time, out);
      const now = Math.abs(out.hip) > .05;
      if (now && !active) {
        if (last != null) assert.ok(time - last >= 15 && time - last <= 25, id + ' gap ' + (time - last));
        last = time;
        count++;
      }
      active = now;
    }
    assert.ok(count >= 8, id + ' shifts ' + count);
  }
});

test('listening hands rest on different parts of the lap', {
  skip: !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE),
}, async t => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const { avatar, bone, THREE: T } = await load();
  const v = () => new T.Vector3();
  for (const id of ['tv', 'music']) {
    const a = station(id, model.furniture, nav, nav.spawn()), last = {};
    let step = 0, minDown = Infinity, separation = Infinity;
    for (let i = 0; i <= 2100; i++) {
      const time = i / 60;
      avatar.update({ x: a.seat.x, z: a.seat.y, yaw: a.yaw, seated: true,
        seatOffset: a.seat.seatOffset, visible: true, dt: 1 / 60,
        life: { ...a, id, choreography: true, t: time, weight: Math.min(1, time * 1.6) } });
      const wrists = [];
      for (const side of ['l', 'r']) {
        const palm = bone('palm' + side), p = palm.getWorldPosition(v());
        if (last[side]) step = Math.max(step, p.distanceTo(last[side]));
        last[side] = p;
        wrists.push(p.clone());
        if (side === 'l' && time >= 12 && time < 13)
          minDown = Math.min(minDown, v().set(0, 0, -1).transformDirection(palm.matrixWorld).y * -1);
      }
      if (time >= 12 && time < 13) {
        const inv = avatar.root.quaternion.clone().invert();
        const left = wrists[0].sub(avatar.root.position).applyQuaternion(inv);
        const right = wrists[1].sub(avatar.root.position).applyQuaternion(inv);
        left.x *= -1;
        const distance = id === 'tv' ? right.distanceTo(left) : Math.abs(right.z - left.z);
        separation = Math.min(separation, distance);
      }
    }
    t.diagnostic(id + ' palm down ' + minDown.toFixed(2) + ', asymmetry ' +
      separation.toFixed(2) + ' cm, wrist step ' + step.toFixed(2) + ' cm');
    assert.ok(minDown > .6, id + ' left palm lies down');
    assert.ok(separation > 6, id + ' hands are asymmetric');
    assert.ok(step <= 8, id + ' wrist step');
  }
});
