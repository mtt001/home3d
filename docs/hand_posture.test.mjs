import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { createArmReach } from './avatar_rig.js';
import { petHandSurface } from './owner_play.js';
import { grasp } from './life_transition.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const deg = 180 / Math.PI;

test('relaxed fingers curve progressively and each joint respects the speed limit', { skip }, async () => {
  const { THREE: T } = await load();
  const root = new T.Group(), palm = new T.Bone();
  root.add(palm);
  const joints = [];
  for (let f = 0; f < 4; f++) {
    let parent = palm;
    joints[f] = [];
    for (let j = 0; j < 3; j++) {
      const b = new T.Bone();
      b.name = 'fseg-l-' + f + '-' + 'abc'[j];
      parent.add(b); parent = b; joints[f].push(b);
    }
  }
  root.updateMatrixWorld(true);
  const arms = createArmReach({ THREE: T, root, parts: { palmL: palm } });
  arms.grip('L', 0, 2.5, 0, 0, 1);
  assert.deepEqual(joints.map(c => Math.round(c[0].quaternion.angleTo(new T.Quaternion()) * deg)), [20, 25, 32, 40]);
  arms.settleFingers(1 / 60, true);
  for (let frame = 0; frame < 30; frame++) {
    const before = joints.map(c => c.map(b => b.quaternion.clone()));
    arms.restore(); root.updateMatrixWorld(true);
    arms.grip('L', 1, 3.6);
    arms.settleFingers(1 / 60);
    for (let f = 0; f < 4; f++) {
      const speed = joints[f].reduce((n, b, j) => n + b.quaternion.angleTo(before[f][j]) * deg * 60, 0);
      assert.ok(speed <= 400.01, 'finger speed ' + speed);
    }
  }
  arms.restore();
});

test('pet contact frame is just outside the stroke path along its normal', { skip }, async () => {
  const { THREE: T } = await load();
  const surface = new T.Vector3(2, 3, 4), normal = new T.Vector3(1, 2, 1).normalize();
  const point = petHandSurface(surface.clone(), normal);
  assert.ok(point.clone().sub(surface).dot(normal) >= .15);
  assert.ok(point.clone().sub(surface).cross(normal).length() < 1e-6);
});

test('wrist orientation follows the start of the reach', () => {
  const g = grasp({ choreography: true, id: 'coffee', t: .08 }, 1, [11, 29, 110]);
  assert.ok(g.reach > 0);
  assert.equal(g.wrist, 0);
  assert.ok(grasp({ choreography: true, id: 'coffee', t: .72 }, 1, []).wrist > .99);
});

test('seated palms and finger roots lie above the thigh centre lines', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const at = name => bone(name).getWorldPosition(new T.Vector3());
  for (let i = 0; i < 120; i++) avatar.update({ x: 0, z: 0, yaw: 0, seated: true, seatOffset: 5, visible: true, dt: 1 / 60 });
  avatar.root.updateMatrixWorld(true);
  for (const side of ['l', 'r']) {
    const hip = at('upperleg' + side), knee = at('lowerleg' + side);
    const line = knee.clone().sub(hip);
    for (let f = 0; f < 4; f++) {
      const tip = at('fseg-' + side + '-' + f + '-c');
      const u = Math.max(0, Math.min(1, tip.clone().sub(hip).dot(line) / line.lengthSq()));
      const height = tip.y - hip.clone().addScaledVector(line, u).y;
      assert.ok(height > 5.5, side + ' finger ' + f + ' height ' + height);
    }
  }
});

test('phone fingers stay on the outside of the head', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  for (let i = 0; i < 240; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 60,
    life: { id: 'phone', t: 4 + i / 60, weight: 1 } });
  avatar.root.updateMatrixWorld(true);
  const head = bone('head');
  for (let f = 0; f < 4; f++) {
    const tip = bone('fseg-r-' + f + '-c').getWorldPosition(new T.Vector3());
    head.worldToLocal(tip);
    assert.ok(tip.x < -.18, 'finger ' + f + ' head-local x ' + tip.x);
  }
});
