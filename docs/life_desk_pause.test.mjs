import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';
import { deskBreak, deskResponse } from './life_desk_pause.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test(
  '4C desk: pause after the evening line, wave to the seated dog, then resume the drag',
  { skip },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const life = { ...station('desk', m.furniture, nav, nav.spawn()), weight: 1, choreography: true };
    const owner = { ...life.seat, id: 'desk', itemId: life.itemId };
    const brain = makeDogBrain(m, m.furniture);
    brain.setLivingRoom({ life: true, needs: true, owner, ownerActivity: owner, hour: 10 });
    const { avatar, THREE: T, bone } = await load();
    const head = bone('head'),
      palm = bone('palmr');
    const last = new T.Vector3(),
      v = new T.Vector3(),
      eye = new T.Vector3(),
      forward = new T.Vector3(),
      prev = new T.Vector3();
    let trailStart;
    let step = 0,
      angle = 0,
      gaze = 0,
      frames = 0,
      bend = 0;
    for (let i = 0; i <= 1140; i++) {
      owner.t = life.t = i / 60;
      const dogs = brain.update(1 / 60);
      const dog = dogs.find((p) => p.id === '狗-2');
      avatar.update({
        x: owner.x,
        z: owner.y,
        yaw: owner.yaw,
        visible: true,
        dt: 1 / 60,
        life,
        dogs,
        seated: true,
        seatOffset: owner.seatOffset,
      });
      palm.getWorldPosition(v);
      forward.set(0, 0, 1).transformDirection(head.matrixWorld);
      if (i > 645 && i < 1030) {
        step = Math.max(step, last.distanceTo(v));
        angle = Math.max(angle, (prev.angleTo(forward) * 180) / Math.PI);
      }
      prev.copy(forward);
      last.copy(v);
      if (i === 780) trailStart = avatar.root.getObjectByName('life-trail').instanceMatrix.version;
      if (i === 840) {
        const trail = avatar.root.getObjectByName('life-trail');
        assert.ok(trail.instanceMatrix.version - trailStart >= 29);
        assert.equal(avatar.root.getObjectByName('life-selection').visible, false);
        const keys = avatar.root.getObjectByName('life-keyboard').children.find((o) => o.isInstancedMesh);
        const matrix = new T.Matrix4();
        for (let j = 0; j < keys.count; j++) {
          keys.getMatrixAt(j, matrix);
          assert.ok(matrix.elements[13] > 1.28);
        }
      }
      if (i >= 798 && i <= 876 && dog.state === 'sit') {
        head.localToWorld(eye.set(0, 0.175, 0.256));
        gaze = Math.max(gaze, (forward.angleTo(v.set(dog.x, 37, dog.y).sub(eye)) * 180) / Math.PI);
        const forearm = last.clone().sub(bone('lowerarmr').getWorldPosition(v));
        const hand = new T.Vector3(0, 1, 0).transformDirection(palm.matrixWorld);
        bend = Math.max(bend, (forearm.angleTo(hand) * 180) / Math.PI);
        frames++;
      }
      if (i === 1100) assert.ok(avatar.root.getObjectByName('life-selection').visible);
    }
    console.log({ step, angle, gaze, frames, bend });
    assert.ok(bend < 48 && frames > 60 && step < 2 && angle < 3 && gaze < 7);
  },
);

test('desk greeting skips walkers and other rooms, keeps a stable target, and resets on cancellation', () => {
  const pose = { id: 'desk', t: 11.2, seat: { panel: {} }, yaw: 0, choreography: true };
  const dog = { id: '狗-2', activity: 'desk', x: 78, y: 20, state: 'down', excitement: 0 };
  for (const change of [
    { id: '狗-1' },
    { activity: 'tvSide' },
    { speed: 30 },
    { airborne: true },
    { x: 200 },
    { x: -80 },
    { y: 95 },
  ]) {
    const pause = deskBreak();
    assert.equal(pause(pose, [{ ...dog, ...change }], 0, 0), pose);
  }
  const pause = deskBreak();
  assert.equal(pause(pose, [dog], 0, 0).pause.dx, 78);
  assert.equal(pause({ ...pose, t: 14 }, [], 0, 0).pause.dx, 78);
  assert.equal(pause({ ...pose, t: 18 }, [], 0, 0).t, 12);
  assert.equal(pause(null, [], 0, 0), null);
  assert.equal(pause(pose, [], 0, 0), pose);
  const room = { needs: true, ownerActivity: { ...pose, t: 14, x: 0, y: 0 } };
  deskResponse({ ...room, busy: true }, dog);
  assert.equal(dog.state, 'down');
  deskResponse(room, dog);
  assert.equal(dog.state, 'sit');
  assert.deepEqual([dog.x, dog.y], [78, 20]);
});
