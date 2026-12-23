// Owner 12/24: he stands, sits and pets like a relaxed person, measured on the real avatar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const deg = 180 / Math.PI;

async function rig() {
  const { avatar, bone, THREE } = await load();
  const at = name => bone(name).getWorldPosition(new THREE.Vector3());
  const run = (o, frames) => {
    for (let i = 0; i < frames; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 30, ...o });
    avatar.root.updateMatrixWorld(true);
  };
  const fresh = () => { avatar.hide(); run({}, 60); };
  const elbow = s => at('upperarm' + s).sub(at('lowerarm' + s)).angleTo(at('palm' + s).sub(at('lowerarm' + s))) * deg;
  const wrist = s => new THREE.Vector3(0, 1, 0).applyQuaternion(bone('palm' + s).getWorldQuaternion(new THREE.Quaternion()))
    .angleTo(at('palm' + s).sub(at('lowerarm' + s))) * deg;
  return { THREE, avatar, at, run, fresh, elbow, wrist };
}

test('standing: the feet are about hip width apart, one knee rests', { skip }, async () => {
  const { at, run, fresh } = await rig();
  fresh(); run({}, 200);
  const apart = Math.hypot(at('footl').x - at('footr').x, at('footl').z - at('footr').z);
  assert.ok(apart > 20 && apart < 29.5, `feet ${apart.toFixed(1)} cm apart (was 30.7)`);
  const bend = ['l', 'r'].map(s => 180 - at('upperleg' + s).sub(at('lowerleg' + s)).angleTo(at('foot' + s).sub(at('lowerleg' + s))) * deg);
  assert.ok(Math.abs(bend[0] - bend[1]) > 10, `knees ${bend.map(Math.round)}`);
});

test('sitting: the hands on his thighs follow the forearms', { skip }, async () => {
  const { run, fresh, wrist } = await rig();
  fresh(); run({ seated: true, y: 45, seatOffset: 5 }, 90);
  for (const s of ['l', 'r']) assert.ok(wrist(s) < 36, `${s} wrist ${wrist(s).toFixed(0)} deg (was over 60)`);
  run({}, 60);
});

test('petting: the free arm bends and rests on the raised knee', { skip }, async () => {
  const { THREE, at, run, fresh, elbow } = await rig();
  fresh();
  run({ play: { phase: 'pet', age: 2, weight: 1, hand: 1, bend: 1, wave: 0, target: new THREE.Vector3(17, 34, -50), normal: new THREE.Vector3(0, 1, 0) } }, 60);
  assert.ok(elbow('l') < 130, `free elbow ${elbow('l').toFixed(0)} deg (was 169)`);
  assert.ok(at('lowerlegl').y > at('lowerlegr').y + 15, 'the left knee is the raised one');
  const gap = at('palml').distanceTo(at('lowerlegl'));
  assert.ok(gap < 16, `free hand ${gap.toFixed(1)} cm from the raised knee`);
  run({}, 30);
});

test('blinks come at uneven intervals, 2 to 6 s apart', { skip }, async () => {
  const { THREE } = await rig();
  const { makePortrait } = await import('./avatar_face.js');
  const outfit = new THREE.Mesh(new THREE.BufferGeometry()), fit = new THREE.Group();
  outfit.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  outfit.userData.parts = [{ name: 'outfit-brow', vertexStart: 0, vertexCount: 1 }];
  const step = makePortrait(THREE, outfit, fit);
  const starts = [];
  let shut = false;
  for (let i = 0; i < 60 * 90; i++) {
    const { blink } = step(1 / 60, false, 0, null, 0);
    if (blink > .5 && !shut) starts.push(i / 60);
    shut = blink > .5;
  }
  const gaps = starts.slice(1).map((t, i) => t - starts[i]);
  assert.ok(gaps.every(g => g > .2 && g < 6.2), `gaps ${gaps.map(g => g.toFixed(1))}`);
  assert.ok(new Set(gaps.map(g => g.toFixed(1))).size > 6, 'not a metronome');
});
