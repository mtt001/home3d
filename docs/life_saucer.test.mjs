import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station, createLife, storyAt } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { grasp } from './life_transition.js';
import { atCounter, coffeeGrip } from './life_saucer.js';

const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const coffee = station('coffee', M.furniture, nav, nav.spawn());
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const dt = 1 / 60;
function start() {
  const win = globalThis.window,
    doc = globalThis.document;
  try {
    globalThis.window = { addEventListener() {} };
    globalThis.document = { createElement: () => ({ style: {} }) };
    const life = createLife({
      host: { append() {}, dataset: {} },
      begin: (id) => (id === 'coffee' ? { ...coffee, path: [] } : { id, path: [{ x: 0, y: 0 }] }),
      stop() {},
      select: storyAt,
    });
    life.replay(-1.5 * 3600000);
    return life;
  } finally {
    globalThis.window = win;
    globalThis.document = doc;
  }
}

test('coffee counter returns to the same support each cycle and manual controls interrupt immediately', () => {
  const p = { ...coffee, choreography: true, t: 0 };
  assert.ok(atCounter(p));
  assert.ok(!atCounter({ ...p, choreography: false }));
  for (const t of [0, 8.5, 9.99, 10, 18.5]) {
    p.t = t;
    assert.equal(coffeeGrip(p), 0);
    const g = grasp(p, 1, [11, 29, 110]);
    assert.equal(g.grip, 0);
    assert.equal(g.start[2] - 5, coffee.height + 1);
  }
  const life = start();
  for (let i = 0; i < 230; i++) life.tick(dt, true, false);
  life.replay(-3600000);
  assert.ok(life.holding);
  life.cancel();
  assert.ok(!life.active && !life.holding);
  for (let i = 0; i < 60; i++) life.tick(dt, false, false);
  assert.equal(life.pose, null);
});

test(
  'the 4C counter supports the cup before the wrist releases, including a mid-sip transition',
  { skip },
  async () => {
    const { avatar, bone, THREE: T } = await load();
    for (const exit of [2.15, 3.5, 8.65]) {
      const life = start();
      let previous,
        anchor,
        peak = 0,
        release = 0,
        travel = 0;
      for (let i = 0; i < 760; i++) {
        if (life.activity && life.pose.t >= exit) life.replay(-3600000);
        life.tick(dt, true, false);
        const pose = life.pose;
        if (!pose && !life.holding && previous) travel++;
        avatar.update({
          visible: true,
          dt,
          x: 20 + travel,
          z: 10,
          yaw: coffee.yaw + travel * 0.02,
          walking: travel > 0,
          life: pose,
        });
        if (!pose && !previous) continue;
        const mug = avatar.root.getObjectByName('life-R');
        const plate = avatar.root.getObjectByName('life-saucer');
        const bottom = mug.localToWorld(new T.Vector3(-7, -5, 0));
        const center = plate.localToWorld(new T.Vector3(0, 1, 0));
        anchor ??= center.clone();
        assert.ok(Math.abs(center.y - coffee.height - 1) < 0.001);
        assert.ok(center.distanceTo(anchor) < 0.02, 'plate slid ' + center.distanceTo(anchor));
        const gap = bottom.distanceTo(center);
        if (previous) peak = Math.max(peak, bottom.distanceTo(previous));
        previous = bottom;
        if (pose && coffeeGrip(pose) <= 0.82) {
          assert.ok(gap < 0.02, 'cup lifted before grip ' + gap);
          release = Math.max(
            release,
            bone('palmr').getWorldPosition(new T.Vector3()).distanceTo(mug.getWorldPosition(new T.Vector3())),
          );
        }
        if (travel) {
          assert.ok(mug.parent.visible && gap < 0.02);
          if (travel === 40) break;
        }
      }

      assert.equal(travel, 40);
      assert.ok(peak < 1.5);
      assert.ok(release > 15);
      life.reset();
      avatar.update({ visible: true, dt, x: 20, z: 10, yaw: coffee.yaw, life: null });
      assert.equal(avatar.root.getObjectByName('life-R').parent.visible, false);
    }
  },
);

test('coffee at the 4C counter: thumb opposes all four pads until the cup is down', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const hand = avatar.root.getObjectByName('outfit-baked');
  const parts = ['thumb-r', ...[0, 1, 2, 3].map((i) => 'finger-r-' + i + '-c')].map((name) =>
    hand.userData.parts.find((p) => p.name === 'outfit-' + name),
  );
  const thumb = bone('thumb1r'),
    rest = thumb.position.clone();
  const life = { ...coffee, choreography: true, weight: 1 };
  const opts = { x: coffee.end.x, z: coffee.end.y, yaw: coffee.yaw, visible: true, dt };
  const v = new T.Vector3(),
    gaps = parts.map(() => 0);
  let held = 0,
    min = Infinity;
  for (let i = 0; i <= 510; i++) {
    life.t = i * dt;
    avatar.update({ ...opts, life });
    const cup = avatar.root.getObjectByName('life-R');
    const closed = coffeeGrip(life) >= 0.78;
    if (closed) held++;
    for (const [index, p] of parts.entries()) {
      let gap = Infinity,
        z;
      for (let j = 0; j < p.vertexCount; j++) {
        cup.worldToLocal(hand.localToWorld(hand.getVertexPosition(p.vertexStart + j, v)));
        const radius = 4 + (0.8 * (v.y + 4.6)) / 9.4;
        const distance = Math.max(Math.hypot(v.x + 7, v.z) - radius, Math.abs(v.y) - 5);
        if (distance < gap) {
          gap = distance;
          z = v.z;
        }
      }
      min = Math.min(min, gap);
      if (!closed) continue;
      assert.ok(index ? z < -3.5 : z > 2.5, 'opposite sides at frame ' + i);
      gaps[index] = Math.max(gaps[index], Math.abs(gap));
    }
  }
  console.log({ held, gaps, min });
  assert.ok(held > 390 && min >= 0 && gaps.every((g) => g < 0.1));
  avatar.update({ ...opts, life: { ...life, t: 3.5 } });
  assert.ok(thumb.position.distanceTo(rest) > 0.01);
  avatar.update(opts);
  assert.ok(thumb.position.distanceTo(rest) < 1e-6);
});
