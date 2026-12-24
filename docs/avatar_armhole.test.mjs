import test from 'node:test';
import assert from 'node:assert/strict';
import * as exercise from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';
import {shirtProbe,ANGLES} from '../tools/shirt_probe.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

// Torso units are about 35 cm. A raised arm must still grow out of one shirt.
function check(cloth, label) {
  assert.ok(cloth.gap < 1e-4, `${label}: armhole gap ${cloth.gap}`);
  // Up to 2.51 on one edge of the first ring with the arm overhead: the price of a real shoulder corner.
  assert.ok(cloth.worst < 2.55, `${label}: cloth stretched ${cloth.worst.toFixed(2)}x at ${cloth.where}`);
  assert.ok(cloth.girth > .75, `${label}: sleeve pinched to ${cloth.girth.toFixed(2)} of its girth`);
  assert.ok(cloth.cloth > .7, `${label}: armhole cloth gathered to ${cloth.cloth.toFixed(2)}`);
}

test('the shirt stays one piece with the arms from hanging to overhead, to the front and the side', {skip}, async t => {
  const rig = await load(), {avatar} = rig, probe = shirtProbe(rig);
  t.after(() => avatar.hide());
  for (const way of ['front', 'side']) for (const angle of ANGLES) {
    avatar.hide();
    avatar.update({x: 0, z: 0, yaw: 0, dt: 1 / 60, visible: true});
    probe.raise(angle, way);
    check(probe.measure(), `${way} ${angle}`);
  }
});

test('the shirt holds together through every exercise, the triceps and chest stretches included', {skip}, async t => {
  const rig = await load(), {avatar} = rig, probe = shirtProbe(rig);
  t.after(() => avatar.hide());
  const moves = [...exercise.ROUTINE, ...exercise.FITNESS, ...exercise.WARMUP, ...exercise.STRETCH, ...exercise.MOBILITY]
    .filter((m, i, all) => m?.id && all.findIndex(n => n.id === m.id) === i);
  for (const id of ['triceps', 'chest', 'reach']) assert.ok(moves.some(m => m.id === id), id);
  for (const move of moves) {
    const pose = exercise.makePose();
    avatar.hide();
    for (let i = 0; i <= 84; i++) {
      exercise.movePose(pose, move, i / 12);
      avatar.update({x: 0, z: 0, yaw: 0, dt: 1 / 30, visible: true, exercise: {pose}});
      if (i > 20 && i % 7 === 0) check(probe.measure(), `${move.id} frame ${i}`);
    }
  }
});

test('the armholes cost no triangles: the figure stays within its budget', {skip}, async () => {
  const {avatar} = await load();
  let triangles = 0;
  const mesh = avatar.root.getObjectByName('outfit-baked');
  for (const part of mesh.userData.parts) triangles += part.indexCount / 3;
  // 21,152 before the armholes; the shoulder caps went and the armhole cells were cut out.
  assert.ok(triangles < 21152 + 3000, `outfit draws ${triangles}`);
  assert.equal(mesh.userData.parts.filter(p => /shoulder-cap/.test(p.name)).length, 0);
});

test('the side of the shirt stays with the body, however high the arms go', {skip}, async t => {
  const rig = await load(), {avatar, THREE} = rig, probe = shirtProbe(rig);
  t.after(() => avatar.hide());
  const mesh = avatar.root.getObjectByName('outfit-baked'), torso = rig.bone('torso');
  const shirt = mesh.userData.parts.find(p => p.name === 'outfit-smooth-shirt-torso');
  // More than ~12 cm under the armpit (torso units are about 35 cm).
  const low = Array.from({length: shirt.vertexCount}, (_, i) => shirt.vertexStart + i)
    .filter(v => mesh.geometry.attributes.position.getY(v) < -.2);
  const read = () => { avatar.root.updateMatrixWorld(true);
    return low.map(v => torso.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(v, new THREE.Vector3())))); };
  avatar.hide(); avatar.update({x: 0, z: 0, yaw: 0, dt: 1 / 60, visible: true});
  const rest = read();
  for (const way of ['front', 'side']) {
    avatar.hide(); avatar.update({x: 0, z: 0, yaw: 0, dt: 1 / 60, visible: true});
    probe.raise(175, way);
    const moved = Math.max(...read().map((p, i) => p.distanceTo(rest[i])));
    assert.ok(moved < .01, `${way}: the side follows the arm by ${(moved * 35).toFixed(1)} cm`);
  }
});
