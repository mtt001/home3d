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

// R5: with real leg IK the knee is a bone-position angle. Midstance (the middle half of the support phase) must stay
// nearly straight (>= 165 deg) and, new, must not be locked flat (< 179.5 deg): a soft knee reads as a person, not a
// robot, and keeps the IK away from the fully stretched singularity.
test('support knees stay nearly straight through midstance', { skip }, async () => {
  const { pose, gait, world } = await rig();
  assert.ok(gait.ready, 'all gait bones must be found');
  for (const side of ['l', 'r']) {
    for (let i=0; i<=20; i++) {
      pose('Man_Walk', (0.25 + i/40 + (side==='r' ? .5 : 0)) % 1, walking);
      const knee = world('lowerleg'+side);
      const angle = world('upperleg'+side).sub(knee).angleTo(world('foot'+side).sub(knee))*180/Math.PI;
      assert.ok(angle >= 165 && angle < 179.5, side+' support knee '+angle.toFixed(1));
    }
  }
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
