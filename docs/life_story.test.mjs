import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storyDay, storyAt, station, createLife, direct } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { load } from '../tools/motion_fixture.mjs';
import { action, stir } from './life_story.js';
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test('extended Taipei schedule and film replay visit reachable 4C stations', () => {
  const seen = [];
  globalThis.document = { createElement: () => ({ style: {} }) };
  globalThis.window = { addEventListener() {} };
  try {
    let start = nav.spawn();
    const life = createLife({
      host: { append() {}, dataset: {} },
      select: storyAt,
      begin(id) {
        const a = station(id, M.furniture, nav, start);
        assert.ok(a, id);
        assert.ok(a.path.every((p) => nav.free(p.x, p.y)));
        if (id === 'fridge') assert.ok(a.focus.x - a.end.x >= 42, 'room for the door sweep');
        if (id === 'balcony') assert.ok(a.end.x < 52);
        const camera = direct({ dx: 100, dz: 50, y: 150, targetY: 80 }, a.end, M.walls, {
          ...a,
          t: 25,
          weight: 1,
        });
        assert.ok(Object.values(camera).every(Number.isFinite));
        start = a.end;
        seen.push(id);
        return { ...a, path: [] };
      },
      stop() {},
    });
    for (let i = 0; i < 1440; i++) {
      life.replay((i + 360 - 480) * 60000);
      life.tick(0.05, true, false);
    }
    assert.deepEqual(
      seen,
      storyDay.map((r) => r[1]),
    );
    life.replay(null);
    assert.ok(!life.active);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
});
test('doors precede pickup and a drawer closes after the hand clears', () => {
  for (let i = 0; i < 840; i++) {
    const a = action('fridge', i / 60);
    if (a.bottle > 0) assert.ok(a.door > 0.99);
    assert.ok(Math.abs(a.drawer - action('cook', (i + 1) / 60).drawer) < 0.03);
  }
});
test('real dog grid, lap jump, sit before eating and cancellation', () => {
  const brain = makeDogBrain(M, structuredClone(M.furniture));
  const room = { life: true };
  brain.setLivingRoom(room);
  for (const id of ['read', 'feed']) {
    const a = station(id, M.furniture, nav, nav.spawn());
    const o = (room.ownerActivity = { id, ...(a.seat || a.end), yaw: a.yaw });
    const states = [[], []];
    let high = 0;
    for (let i = 0; i < 280; i++) {
      o.t = i / 20;
      brain.update(0.05);
      brain.poses.forEach((p, j) => {
        states[j].push(p.state);
        high = Math.max(high, p.elevation || 0);
      });
    }
    if (id === 'read') assert.equal(high, 56);
    else
      for (const s of states)
        assert.ok(
          s.includes('stand') && s.indexOf('sit') > s.indexOf('stand') && s.indexOf('eat') > s.indexOf('sit'),
        );
  }
  room.ownerActivity = null;
  brain.update(0.05);
  for (const p of brain.poses) assert.ok(!brain.isPlaying(p.id));
});
test('real GLB wrists carry props and release on cancel', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  for (const [, id] of storyDay) {
    const a = station(id, M.furniture, nav, nav.spawn());
    const pose = { ...a, weight: 1 };
    for (let i = 0; i < 144; i++) {
      pose.t = i / 10;
      avatar.update({
        visible: true,
        dt: 0.1,
        x: 0,
        z: 0,
        yaw: 0,
        seated: !!a.seat,
        seatOffset: a.seat?.seatOffset,
        life: pose,
      });
      const group = avatar.root.children.find((o) => o.visible && o.getObjectByName('life-R'));
      for (const side of ['L', 'R']) {
        const grip = group.getObjectByName('life-' + side).getWorldPosition(new T.Vector3());
        assert.ok(
          grip.distanceTo(bone('palm' + side.toLowerCase()).getWorldPosition(new T.Vector3())) < 0.1,
          id,
        );
      }
      if (id === 'fridge' && i === 60)
        assert.ok(
          group
            .getObjectByName('life-milk')
            .getWorldPosition(new T.Vector3())
            .distanceTo(bone('palmr').getWorldPosition(new T.Vector3())) < 0.1,
        );
    }
  }
  avatar.update({ visible: true, dt: 0.05, x: 0, z: 0, yaw: 0 });
  assert.ok(!avatar.root.children.some((o) => o.visible && o.getObjectByName('life-R')));
});

test('wok transfer follows wrist lift and settles before the next toss', () => {
  let last = stir(0),
    flights = 0;
  for (let i = 1; i <= 840; i++) {
    const now = stir(i / 60);
    if (now.toss && !last.toss) flights++;
    if (now.toss > 0.5) assert.ok(now.lift > 0.55);
    assert.ok(Math.abs(now.tip - last.tip) < 0.04);
    last = now;
  }
  assert.ok(flights >= 2);
  assert.equal(last.tip, 0);
});
