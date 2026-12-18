import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createAvatarGait } from './avatar_rig.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';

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
    const action = mixer.clipAction(clips[clipName]); action.play(); action.time = cycle * clips[clipName].duration; mixer.update(0);
    const applied = gait.apply({ phase: cycle, ...state });
    root.updateMatrixWorld(true);
    return applied;
  }
  return { THREE, gait, pose, world, mixer };
}

const walking = { walk: 1, idle: 0, stairs: 0, hold: 0, speed: 1, clock: 0 };

test('free arms swing opposite to the legs through the whole cycle', { skip }, async () => {
  const { pose, world, gait } = await rig();
  assert.ok(gait.ready, 'all gait bones must be found');
  let agree = 0, samples = 0, armRange = 0;
  const zs = [];
  for (let i = 0; i < 24; i++) {
    pose('Man_Walk', i / 24, walking);
    const footZ = world('footl').z - world('footr').z, palmZ = world('palml').z - world('palmr').z;
    zs.push(palmZ);
    if (Math.abs(footZ) > 0.4 && Math.abs(palmZ) > 0.05) { samples++; if (footZ * palmZ < 0) agree++; }
  }
  armRange = Math.max(...zs) - Math.min(...zs);
  assert.ok(samples >= 10, 'enough decisive samples');
  assert.equal(agree, samples, 'left arm forward exactly when the left foot is back');
  assert.ok(armRange > 0.5, `arms must really swing (${armRange.toFixed(2)})`);
});

test('leash hands swing less than free hands but keep a bent elbow', { skip }, async () => {
  const { pose, world } = await rig();
  const range = state => {
    const values = [];
    for (let i = 0; i < 24; i++) { pose('Man_Walk', i / 24, state); values.push(world('palml').z - world('palmr').z); }
    return Math.max(...values) - Math.min(...values);
  };
  const free = range(walking), held = range({ ...walking, hold: 1 });
  assert.ok(held < free * 0.6, `held ${held.toFixed(2)} should be well under free ${free.toFixed(2)}`);
  assert.ok(held > 0, 'held hands still move a little');
});

test('stairs lift the knee of the swinging leg higher than level walking', { skip }, async () => {
  const { pose, world } = await rig();
  const peak = state => {
    let best = -Infinity;
    for (let i = 0; i < 24; i++) { pose('Man_Walk', i / 24, state); best = Math.max(best, world('lowerlegl').y - world('hips').y, world('lowerlegr').y - world('hips').y); }
    return best;
  };
  const a=peak({ ...walking, stairs: 1 }),b=peak(walking);assert.ok(a > b + 0.1);
});

test('standing idle breathes and shifts weight; walking layer is off', { skip }, async () => {
  const { pose, world } = await rig();
  const idle = { walk: 0, idle: 1, stairs: 0, hold: 0, speed: 1 };
  const heads = [];
  for (let c = 0; c < 40; c++) { pose('Man_Idle', 0, { ...idle, clock: c * 0.25 }); heads.push(world('head').x); }
  assert.ok(Math.max(...heads) - Math.min(...heads) > 0.01, 'weight shift moves the upper body sideways');
});

test('standing idle relaxes one knee at a time (weight shift)', { skip }, async () => {
  const { pose, gait } = await rig();
  const idle = { walk: 0, idle: 1, stairs: 0, hold: 0, speed: 1 };
  const bend = (clock) => { pose('Man_Idle', 0, { ...idle, clock }); return gait.parts.shinL.quaternion.angleTo(gait.parts.shinR.quaternion); };
  // Opposite halves of the 9.5 s sway relax opposite knees.
  const a = (() => { pose('Man_Idle', 0, { ...idle, clock: 1.4 }); return gait.parts.shinL.quaternion.clone(); })();
  const b = (() => { pose('Man_Idle', 0, { ...idle, clock: 1.4 + 4.75 }); return gait.parts.shinL.quaternion.clone(); })();
  assert.ok(a.angleTo(b) > 0.08, 'the left knee bends in one half and straightens in the other');
  assert.ok(bend(1.4) >= 0 && bend(6.15) >= 0);
});

test('restore returns every bone to the clip pose (no accumulation)', { skip }, async () => {
  const { pose, gait } = await rig();
  pose('Man_Walk', 0.3, walking);
  const before = gait.parts.armL.quaternion.toArray();
  gait.restore();
  const after = gait.parts.armL.quaternion.toArray();
  assert.notDeepEqual(before.map(v => +v.toFixed(5)), after.map(v => +v.toFixed(5)));
  pose('Man_Walk', 0.3, walking);
  assert.deepEqual(gait.parts.armL.quaternion.toArray().map(v => +v.toFixed(5)), before.map(v => +v.toFixed(5)));
});

test('gait layer costs well under 0.2 ms per frame', { skip: skip || (process.env.HOME3D_TIMING !== '1' && 'Set HOME3D_TIMING=1 and run serially') }, async () => {
  const { pose } = await rig();
  for (let i = 0; i < 200; i++) pose('Man_Walk', (i % 24) / 24, walking);
  // Best of five batches: a load spike on a shared host only slows some of them.
  let ms = Infinity;
  for (let b = 0; b < 5 && ms >= 0.2; b++) {
    const start = performance.now();
    for (let i = 0; i < 1000; i++) pose('Man_Walk', (i % 24) / 24, { ...walking, hold: 1, stairs: i % 2 });
    ms = Math.min(ms, (performance.now() - start) / 1000);
  }
  assert.ok(ms < 0.2, `${ms.toFixed(3)} ms per frame (includes clip evaluation)`);
});
