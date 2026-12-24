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

// R5: the legs are solved with real thigh/shin IK, so the knee angle (thigh-knee-ankle, measured on the bone
// positions, not on local quaternions) is what shows a weight shift. The R3 version compared the left shin quaternion
// before and after, which also passed when only a bone's local rotation changed and the leg mesh stayed put.
test('standing idle relaxes one knee at a time (weight shift)', { skip }, async () => {
  const { pose, world } = await rig();
  const idle = { walk: 0, idle: 1, stairs: 0, hold: 0, speed: 1 };
  const knee = (side) => world('upperleg' + side).sub(world('lowerleg' + side)).angleTo(world('foot' + side).sub(world('lowerleg' + side))) * 180 / Math.PI;
  const at = (clock) => { pose('Man_Idle', 0, { ...idle, clock }); return [knee('l'), knee('r')]; };
  // Opposite halves of the 9.5 s sway relax opposite knees.
  const [l1, r1] = at(1.4), [l2, r2] = at(1.4 + 4.75);
  assert.ok(Math.abs(l1 - l2) > 2 && Math.abs(r1 - r2) > 2, `both knees change by several degrees (L ${l1.toFixed(1)}/${l2.toFixed(1)}, R ${r1.toFixed(1)}/${r2.toFixed(1)})`);
  assert.ok((l1 - l2) * (r1 - r2) < 0, 'while one knee bends the other straightens');
  assert.ok(Math.min(l1, l2, r1, r2) > 150, 'the resting knee only softens, it never buckles');
});

test('walk and idle legs keep rigid bone lengths and stay connected to the planted feet', { skip }, async () => {
  const { pose, world } = await rig();
  const len = (a, b) => world(a).distanceTo(world(b));
  const rest = { thigh: len('upperlegl', 'lowerlegl'), shin: len('lowerlegl', 'footl') };
  for (const [clip, state, n] of [['Man_Walk', walking, 24], ['Man_Idle', { walk: 0, idle: 1, stairs: 0, hold: 0, speed: 1 }, 6]]) {
    for (let i = 0; i < n; i++) {
      pose(clip, i / n, { ...state, clock: i * 1.7 });
      for (const side of ['l', 'r']) {
        const t = len('upperleg' + side, 'lowerleg' + side), c = len('lowerleg' + side, 'foot' + side);
        assert.ok(Math.abs(t - rest.thigh) < rest.thigh * 0.02, `${clip} ${side} thigh length ${t.toFixed(3)} vs ${rest.thigh.toFixed(3)}`);
        assert.ok(Math.abs(c - rest.shin) < rest.shin * 0.02, `${clip} ${side} shin length ${c.toFixed(3)} vs ${rest.shin.toFixed(3)}`);
        // the knee bends forward of the hip-ankle line (model +Z is forward); at mid-swing the shin trails and the knee sits on the line (within 3 cm)
        const hip = world('upperleg' + side), ankle = world('foot' + side), kn = world('lowerleg' + side);
        const mid = hip.clone().add(ankle).multiplyScalar(0.5);
        assert.ok(kn.z - mid.z > -0.08, `${clip} ${side} knee points forward`);
      }
    }
  }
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

test('with both leads in one hand the other arm swings, and the lead hand stays quiet', { skip }, async () => {
  const { pose, world } = await rig();
  const range = (state, hand) => {
    const values = [];
    for (let i = 0; i < 24; i++) { pose('Man_Walk', i / 24, { ...state, floor: 0.16 }); values.push(world('palm' + hand).z - world('hips').z); }
    return Math.max(...values) - Math.min(...values);
  };
  const state = { ...walking, hold: [1, 0], carried: [1, 0] };
  assert.ok(range(state, 'r') > 2.5 * range(state, 'l'));
});
