// The trousers fold at a definite knee (12/22: the leg bent like a hose).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercise from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const FRONT = 7.5; // cm; about 5 with the old wide blend
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('seen from the side a deep knee bend has a kneecap: cloth stands well out past the joint', {skip}, async t => {
  const rig = await load(), {avatar, THREE: T, bone} = rig;
  t.after(() => avatar.hide());
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const move = exercise.ROUTINE.find(m => m.id === 'squat'), pose = exercise.makePose();
  avatar.hide();
  for (let i = 0; i < 60; i++) {
    exercise.movePose(pose, move, move.repTime ? move.repTime * 1.5 : 3.5);
    avatar.update({x: 0, z: 0, yaw: 0, dt: 1 / 30, visible: true, exercise: {pose}});
  }
  avatar.root.updateMatrixWorld(true);
  for (const side of ['l', 'r']) {
    const at = name => bone(name + side).getWorldPosition(new T.Vector3());
    const hip = at('upperleg'), knee = at('lowerleg'), foot = at('foot');
    // Past the thigh and away from the shin: the way the kneecap points.
    const out = knee.clone().sub(hip).normalize().sub(foot.clone().sub(knee).normalize()).normalize();
    const part = mesh.userData.parts.find(p => p.name === `outfit-continuous-trouser-${side}`);
    let front = 0;
    for (let v = part.vertexStart; v < part.vertexStart + part.vertexCount; v++) {
      const p = mesh.localToWorld(mesh.getVertexPosition(v, new T.Vector3())).sub(knee);
      if (p.length() < 14) front = Math.max(front, p.dot(out));
    }
    assert.ok(front > FRONT, `${side}: the knee stands ${front.toFixed(2)} cm past the joint`);
  }
});

test('even straight, the trousers are cut to a knee: drawn in just under the joint', {skip}, async () => {
  const {avatar} = await load();
  const mesh = avatar.root.getObjectByName('outfit-baked'), bind = mesh.geometry.attributes.position;
  for (const side of ['l', 'r']) {
    const part = mesh.userData.parts.find(p => p.name === `outfit-continuous-trouser-${side}`);
    const depth = Array.from({length: 22}, (_, i) => {
      const z = Array.from({length: 18}, (_, j) => bind.getZ(part.vertexStart + i * 18 + j));
      return Math.max(...z) - Math.min(...z);
    });
    const knee = depth[14], under = Math.min(depth[16], depth[17], depth[18]);
    assert.ok(under / knee < .88, `${side}: ${(under / knee).toFixed(3)}`);
  }
});
