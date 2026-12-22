import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createAvatarGait } from './avatar_rig.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE or THREE_MODULE to a Three.js module path';

async function rig() {
  const THREE = await import(pathToFileURL(modulePath).href);
  const { GLTFLoader } = await import(pathToFileURL(modulePath.replace('/build/three.module.js', '/examples/jsm/loaders/GLTFLoader.js')).href);
  const buffer = await readFile(new URL('./assets/avatar.glb', import.meta.url));
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength), '', resolve, reject));
  const model = gltf.scene, root = new THREE.Group(); root.add(model);
  const bones = {}; model.traverse(node => { if (node.isBone) bones[node.name.toLowerCase()] = node; });
  const gait = createAvatarGait({ THREE, model, bones, root });
  const mixer = new THREE.AnimationMixer(model);
  const clips = Object.fromEntries(gltf.animations.map(clip => [clip.name, clip]));
  const world = name => new THREE.Vector3().setFromMatrixPosition(bones[name].matrixWorld);
  function pose(clipName, cycle, state) {
    gait.restore();
    mixer.stopAllAction();
    const action = mixer.clipAction(clips[clipName]); action.play(); action.time = cycle * clips[clipName].duration; mixer.update(0);
    gait.apply({ phase: cycle, ...state });
    root.updateMatrixWorld(true);
  }
  return { THREE, gait, pose, world };
}

const walking = { walk: 1, idle: 0, stairs: 0, hold: 0, speed: 1, clock: 0 };

// R5: with real leg IK the knee is a bone-position angle. Midstance (the first 40% of the support phase, before the heel
// rolls up) must be nearly straight (>= 170 deg, the R5 walk used to sit at 165) and not locked flat (< 179.5 deg).
// During heel-off the knee may bend for push-off but never below 125 deg, and at mid-swing it folds clearly (< 135 deg).
test('support knees stay nearly straight through midstance', { skip }, async () => {
  const { pose, gait, world } = await rig();
  assert.ok(gait.ready, 'all gait bones must be found');
  const kneeAngle = (side) => { const knee = world('lowerleg' + side); return world('upperleg' + side).sub(knee).angleTo(world('foot' + side).sub(knee)) * 180 / Math.PI; };
  for (const side of ['l', 'r']) {
    let swingMin = 180;
    for (let i = 0; i <= 40; i++) {
      const q = i / 40;   // phase since this leg's heel strike
      pose('Man_Walk', (0.25 + q + (side === 'r' ? 0.5 : 0)) % 1, walking);
      const angle = kneeAngle(side);
      if (q <= 0.4) assert.ok(angle >= 170 && angle < 179.5, `${side} midstance knee ${angle.toFixed(1)} at q ${q}`);
      else if (q <= 0.55) assert.ok(angle >= 125, `${side} push-off knee ${angle.toFixed(1)}`);
      else swingMin = Math.min(swingMin, angle);
    }
    assert.ok(swingMin < 135 && swingMin > 100, `${side} swing knee folds to ${swingMin.toFixed(1)} deg`);
  }
});

test('the pelvis stays up in the walk: mean height over the cycle is within 4.5 cm of standing', { skip }, async () => {
  const { pose, world } = await rig();
  const unit = 35.17;   // cm per model unit
  const socket = () => (world('upperlegl').y + world('upperlegr').y) / 2;
  pose('Man_Idle', 0, { walk: 0, idle: 1, stairs: 0, hold: 0, speed: 1, clock: 0 });
  const idleY = socket();
  let sum = 0, low = Infinity; const n = 48;
  for (let i = 0; i < n; i++) { pose('Man_Walk', i / n, walking); const y = socket(); sum += y; low = Math.min(low, y); }
  const gap = (idleY - sum / n) * unit, dip = (idleY - low) * unit;
  // Standing tall is about 1.5 cm higher than the old bent-kneed idle; the walk itself is as before.
  assert.ok(gap < 4.5 && gap > -.5, `walking pelvis is ${gap.toFixed(1)} cm below standing on average (R4 was 6.7 cm)`);
  assert.ok(dip < 10.5, `the deepest double-support dip is ${dip.toFixed(1)} cm`);
});

test('idle hands hang below elbows and apart; holding reduces wrist travel', { skip }, async () => {
  const { pose, world, gait } = await rig();
  assert.ok(gait.ready, 'all gait bones must be found');
  const idle = { walk: 0, idle: 1, stairs: 0, hold: 0, speed: 1, clock: 0 };
  pose('Man_Idle', 0, idle);
  const leftWrist = world('palml'), rightWrist = world('palmr');
  assert.ok(leftWrist.y < world('lowerarml').y, 'left wrist below elbow');
  assert.ok(rightWrist.y < world('lowerarmr').y, 'right wrist below elbow');
  assert.ok(Math.abs(leftWrist.x - rightWrist.x) > 0.1, 'idle wrists remain separated laterally');
  const range = hold => {
    const values = [];
    for (let i = 0; i < 24; i++) { pose('Man_Walk', i / 24, { ...walking, hold }); values.push(world('palml').z - world('palmr').z); }
    return Math.max(...values) - Math.min(...values);
  };
  const free = range(0), held = range(1);
  assert.ok(held < free, `held wrist amplitude ${held.toFixed(3)} should be below free ${free.toFixed(3)}`);
});

test('one attached leash only restrains the corresponding wrist', { skip }, async () => {
  const { pose, world } = await rig();
  const travel = [[], []];
  for (let frame = 0; frame < 48; frame++) {
    pose('Man_Walk', frame / 48, { ...walking, hold: [1, 0] });
    travel[0].push(world('palml').z);
    travel[1].push(world('palmr').z);
  }
  const [held, free] = travel.map(values => Math.max(...values) - Math.min(...values));
  assert.ok(held > 0 && held < free * .6);
});
