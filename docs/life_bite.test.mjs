import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C dinner: rigid sticks pick up a bite, meet the lip and come back empty', { skip }, async () => {
  const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(M, () => M.furniture);
  const meal = station('eat', M.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const p = meal.seat;
  const pose = { ...meal, weight: 1, choreography: true };
  const v = new T.Vector3(),
    tip = new T.Vector3(),
    lip = new T.Vector3();
  let peak = 0,
    gap = 0,
    picked = 0,
    served = 0;
  const lipLocal = new T.Vector3(),
    previousLip = new T.Vector3();
  const depth = new Map();
  let lipStep = 0;
  const last = new T.Vector3();
  for (let i = 0; i <= 576; i++) {
    if (i >= 540) pose.setDown = (i - 540) / 60;

    const t = (pose.t = Math.min(i, 540) / 60);
    avatar.update({
      visible: true,
      dt: 1 / 60,
      x: p.x,
      z: p.y,
      yaw: meal.yaw,
      seated: true,
      seatOffset: p.seatOffset,
      life: pose,
    });
    const food = avatar.root.getObjectByName('life-bite');
    const bowl = avatar.root.getObjectByName('life-dinner-bowl');
    food.getWorldPosition(tip);
    bone('head').localToWorld(lip.set(0, -0.0257, 0.254));
    avatar.root.worldToLocal(lipLocal.copy(lip));
    if (i >= 200) {
      if (i > 200) lipStep = Math.max(lipStep, previousLip.distanceTo(lipLocal));
      previousLip.copy(lipLocal);
      depth.set(i, lipLocal.z);
    }
    bowl.worldToLocal(v.copy(tip));
    const [a, b] = food.parent.children;
    const end = a.localToWorld(new T.Vector3(0, 0, -12));
    const other = b.localToWorld(new T.Vector3(0, 0, -12));
    if (i > 100) peak = Math.max(peak, last.distanceTo(end));
    last.copy(end);
    if (pose.setDown != null) continue;
    const clock = t < 2.3 ? -1 : (t - 2.3) % 4.6;
    if (clock >= 0.6 && clock <= 2.1) {
      assert.ok(food.visible);
      assert.ok(end.distanceTo(other) < 2.7);
      assert.ok(end.lerp(other, 0.5).distanceTo(tip) < 0.25);
      if (clock <= 0.68) {
        assert.ok(Math.hypot(v.x, v.z) < 2 && Math.abs(v.y - 4.35) < 1.5);
        picked++;
      }
      if (clock >= 2) {
        gap = Math.max(gap, tip.distanceTo(lip));
        served++;
      }
    }
    if (clock >= 2.4 && clock < 4) assert.ok(!food.visible);
  }
  const bite = avatar.root.getObjectByName('life-bite');
  assert.ok(!bite.visible);
  assert.ok(picked >= 8 && served >= 10);
  // 3.4 s before the nod, 4.4 s at the lip, 5.8 s after withdrawal.
  const advance = depth.get(204) - depth.get(264);
  const recovery = depth.get(348) - depth.get(264);
  const interrupted = depth.get(576) - depth.get(540);
  console.log({ peak, gap, picked, served, advance, recovery, interrupted, lipStep });
  assert.ok(advance > 4 && advance < 8);
  assert.ok(Math.abs(recovery - advance) < 1);
  assert.ok(interrupted > 4, 'release must unwind the nod even with the bite clock paused');
  assert.ok(lipStep < 0.4, 'head moved abruptly');
  assert.ok(gap < 1.8);
  assert.ok(peak < 4);
});
