import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDogBrain } from './dog_brain.js';
import { makeDogRig } from './dog_rig.js';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

test(
  'morning greeting follows both 4C head pivots and releases without a wrist jump',
  { skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const { seat } = station('wake', m.furniture, nav, nav.spawn());
    const { avatar, THREE: T } = await load();
    const brain = makeDogBrain(m, structuredClone(m.furniture)),
      room = { life: true, needs: true };
    brain.setLivingRoom(room);
    const rigs = m.furniture.filter((d) => d.category === 'dog').map((d) => makeDogRig(T, d));
    const records = rigs.map(({ root }, i) => {
      avatar.root.parent.add(root);
      return {
        head: root.getObjectByName('head'),
        palm: avatar.root.getObjectByName(i ? 'PalmL' : 'PalmR'),
        hits: 0,
        step: 0,
        gap: 0,
      };
    });
    const dt = 1 / 60;
    for (const id of ['sleep', 'wake']) {
      const owner = (room.ownerActivity = { id, ...seat });
      for (let i = 0; i < (id === 'sleep' ? 480 : 990); i++) {
        const t = (owner.t = i * dt);
        brain.update(dt);
        rigs.forEach((r, j) => {
          const p = brain.poses[j];
          r.root.position.y = p.elevation || 0;
          r.update(dt, { ...p, viewTarget: { x: seat.x, z: seat.y } });
        });
        avatar.update({
          life: { id, t, weight: 1 },
          visible: true,
          dt,
          x: seat.x,
          z: seat.y,
          yaw: seat.yaw,
          seated: true,
          seatOffset: seat.seatOffset,
        });
        if (id !== 'wake' || t < 8.6) continue;
        records.forEach((r, j) => {
          const current = r.palm.localToWorld(new T.Vector3(0, 0.2, -0.075));
          if (r.last) r.step = Math.max(r.step, current.distanceTo(r.last));
          r.last = current;
          const time = t - 8.85 - j * 2.1;
          if (time >= 1.2 && time <= 2.95) {
            const crown = r.head.getWorldPosition(new T.Vector3());
            crown.y += 11;
            r.gap = Math.max(r.gap, current.distanceTo(crown));
            r.hits++;
          }
        });
      }
    }
    for (const { step, gap, hits } of records) {
      console.log({ step, gap, hits });
      assert.ok(hits >= 100);
      assert.ok(gap < 3.1);
      assert.ok(step < 2.5);
    }
    assert.ok(brain.poses.every((p) => p.state === 'sit'));
  },
);

test('off switch keeps the original seated greeting', async () => {
  const previous = globalThis.location;
  try {
    globalThis.location = { search: '?lifeMorning=off' };
    const { morningPets, morningGreeting } = await import('./life_morning.js?disabled');
    assert.equal(morningPets, false);
    assert.equal(morningGreeting(), undefined);
  } finally {
    if (previous === undefined) delete globalThis.location;
    else globalThis.location = previous;
  }
});

test(
  'no reach for a hidden, absent or distant dog, and release if it leaves mid-stroke',
  { skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) },
  async () => {
    const { morningGreeting } = await import('./life_morning.js');
    const { THREE: T } = await load();
    const scene = new T.Group(),
      root = new T.Group(),
      dog = new T.Group(),
      head = new T.Group();
    scene.add(root, dog);
    dog.name = 'dog-rig-狗-1';
    head.name = 'head';
    dog.add(head);
    const weights = [];
    const arms = {
      sides: { R: { palm: {} }, L: { palm: {} } },
      turn() {},
      reachTo(p, side, { weight }) {
        if (side === 'R') weights.push(weight);
      },
    };
    const greet = morningGreeting(T, root, { getObjectByName: () => ({}) }, arms);
    const tick = (t) => greet({ t, weight: 1 });
    dog.position.set(12, 32, -130);
    tick(10.5);
    tick(0);
    dog.position.z = -70;
    dog.visible = false;
    tick(10.5);
    tick(0);
    scene.remove(dog);
    tick(10.5);
    assert.equal(weights.length, 0);
    tick(0);
    dog.visible = true;
    scene.add(dog);
    tick(10.5);
    scene.remove(dog);
    tick(10.6);
    tick(11.05);
    tick(11.3);
    assert.equal(weights.length, 3);
    assert.equal(weights[0], 1);
    assert.equal(weights[1], 1);
    assert.ok(weights[2] > 0 && weights[2] < 1);
  },
);
