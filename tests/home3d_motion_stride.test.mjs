import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { createStride } from '../docs/fpv_stride.js';
import { createJourneyAudio } from '../docs/world/journey_audio.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const span = xs => Math.max(...xs) - Math.min(...xs);
const dt = 1 / 60;

test('FPV counts individual steps, including low frame rates, braking and resumed travel', () => {
  for (const hz of [30, 60, 120]) {
    const stride = createStride();
    let y = 0;
    for (const [speed, cadence] of [[120, 106], [150, 119], [70, 81]]) {
      let count = 0;
      for (let i = 0; i < 60 * hz; i++) {
        const fromY = y;
        y -= speed / hz;
        const steps = stride.advance({ x: 0, y, fromX: 0, fromY, yaw: 0, dt: 1 / hz });
        for (const step of steps) {
          assert.ok(step.y >= y - 1e-6 && step.y <= fromY + 1e-6);
          assert.equal(step.side, count % 2 ? 'right' : 'left');
          count++;
        }
        assert.ok(stride.phase >= 0 && stride.phase < 1);
      }
      assert.ok(Math.abs(count - cadence) <= 1, [hz, speed, count].join('/'));
      stride.reset();
      assert.equal(stride.phase, 0);
    }
  }
});

test('journey footsteps follow actual contacts and fall back when the avatar is hidden', async t => {
  const hits = [];
  let context;
  const node = () => ({
    connect() {}, disconnect() {}, start() {}, stop() {},
    Q: {}, frequency: {}, gain: { setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
  });
  class FakeAudioContext {
    constructor() { context = this; this.currentTime = 0; this.sampleRate = 256; }
    resume() {}
    close() {}
    createGain = node;
    createBiquadFilter = node;
    createBuffer() { return { getChannelData: () => new Float32Array(512) }; }
    createBufferSource() { return { ...node(), stop: () => hits.push(this.currentTime) }; }
  }
  const original = globalThis.AudioContext;
  globalThis.AudioContext = FakeAudioContext;
  t.after(() => { if (original) globalThis.AudioContext = original; else delete globalThis.AudioContext; });
  const audio = createJourneyAudio();
  assert.equal(await audio.toggle(), true);
  const tick = (t, distance, tracked, contact) => {
    context.currentTime = t;
    audio.update({ type: 'corridor', playing: true, moving: true, walkDistance: distance }, { tracked, contact });
  };
  tick(0, 0, true);
  tick(.5, 70, true); // crossing the old 65 cm threshold is not a step
  tick(.6, 81, true, { side: 'left' });
  tick(1, 132, true, { side: 'right' });
  tick(1.5, 200, false);
  audio.mute();
  tick(2, 270, false);
  assert.deepEqual(hits, [.6, 1, 1.5]);
  audio.dispose();
});

// Measure the production skeleton after the walk clip, IK, accessories and grounding.
async function sample({ speed = 135, held = false, playback = 1, inPlace = false, positionOnly = false }) {
  const { THREE, avatar, bone } = await load();
  const names = ['upperlegl', 'lowerlegl', 'footl', 'footr', 'palml', 'palmr', 'head'];
  const joints = names.map(bone);
  const frames = [], hits = [];
  avatar.hide();
  let distance = 0;
  for (let i = -100; i < 180; i++) {
    distance += speed * playback * dt;
    const z = inPlace ? 0 : -distance;
    const state = avatar.update({ x: 0, z, yaw: 0, visible: true, walking: true, holdLeash: held,
      walkDistance: positionOnly ? undefined : distance, playback, dt });
    if (i < 0) continue;
    avatar.root.updateMatrixWorld(true);
    const [hip, knee, left, right, wrist, other, head] =
      joints.map(j => new THREE.Vector3().setFromMatrixPosition(j.matrixWorld));
    const angle = hip.clone().sub(knee).angleTo(left.clone().sub(knee)) * 180 / Math.PI;
    frames.push({ angle, left, right, width: right.x - left.x, arm: wrist.z - z,
      otherArm: other.z - z, fore: left.z - z, head: head.z - z });
    if (state.contact) hits.push([i, state.contact.side]);
  }
  for (let i = 1; i < hits.length; i++) assert.notEqual(hits[i][1], hits[i - 1][1]);
  assert.ok(hits.length > 3, 'expected alternating contacts');
  const cadence = 3600 * (hits.length - 1) / (hits.at(-1)[0] - hits[0][0]) / playback;
  return { frames, cadence };
}

test('steady walk keeps knees near extension in support, head stable and hands opposite the feet', { skip }, async () => {
  const { frames, cadence } = await sample({});
  const stance = frames.filter(f => f.left.y < 5.02);
  // 127 before the step grew by 1.13 to a man's usual length (owner: he seemed to march in place).
  assert.ok(cadence > 109 && cadence < 116, cadence);
  assert.ok(stance.length > 60 && stance.every(f => f.angle > 157 && f.angle < 179));
  assert.ok(Math.min(...frames.map(f => f.angle)) < 130, 'the return leg must flex');
  assert.ok(frames.every(f => f.width > 11 && f.width < 18), 'two narrow and distinct foot tracks');
  assert.ok(span(frames.map(f => f.head)) < 2, 'no head thrust at each stride');
  // The free arm swings both ways now (shoulder to wrist about -19 to 36 degrees; owner: 走路的姿態), not only forward.
  assert.ok(span(frames.map(f => f.arm)) > 30 && span(frames.map(f => f.arm)) < 62);
  const reach = frames.filter(f => f.fore < -18);
  assert.ok(reach.length > 10 && reach.every(f => f.arm > f.otherArm), 'opposite arm leads');
  const { frames: dogWalk } = await sample({ held: [1, 0] });
  assert.ok(span(dogWalk.map(f => f.arm)) < 22 && span(dogWalk.map(f => f.otherArm)) > 30);
});

test('free play, FPV, in-place walk3d and 5x route playback preserve walking pace', { skip }, async () => {
  for (const [options, expected] of [
    [{ speed: 70, positionOnly: true }, 81], [{ speed: 150 }, 119],
    [{ inPlace: true }, 112], [{ playback: 5 }, 112],
  ]) {
    const { frames, cadence } = await sample(options);
    assert.ok(Math.abs(cadence - expected) < 3, JSON.stringify({ options, cadence }));
    if (options.inPlace) continue;
    let planted = null;
    for (const { left } of frames) {
      if (left.y > 4.8) { planted = null; continue; }
      planted ??= left;
      assert.ok(left.distanceTo(planted) < 1, 'the loaded ankle must stay planted');
    }
  }
});

test('start, 90 degree turn and stop do not jump the feet or collapse the hips', { skip }, async () => {
  const { THREE, avatar, feet, bone } = await load();
  avatar.hide();
  let x = 0, z = 0, walkDistance = 0, previous;
  const hips = [bone('upperlegl'), bone('upperlegr')];
  for (let i = -100; i < 225; i++) {
    const yaw = Math.min(Math.PI / 2, Math.max(0, (i - 60) / 20));
    const walking = i >= 0 && i < 150;
    const delta = walking ? 135 * dt : 0;
    walkDistance += delta;
    x += delta * Math.sin(yaw);
    z -= delta * Math.cos(yaw);
    avatar.update({ visible: true, x, z, yaw, walking, dt, walkDistance });
    avatar.root.updateMatrixWorld(true);
    const pos = feet.map(f => new THREE.Vector3().setFromMatrixPosition(f.matrixWorld));
    if (i >= 0) {
      assert.ok(hips.every(h => h.matrixWorld.elements[13] > 71));
      assert.ok(pos.every((p, j) => p.distanceTo(previous[j]) < 10), 'foot discontinuity at ' + i);
      if (i > 210) assert.ok(pos.every(p => Math.abs(p.y - 4.72) < .05));
    }
    previous = pos;
  }
});
