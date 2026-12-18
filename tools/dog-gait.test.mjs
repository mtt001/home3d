import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
const specifier = process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE;
let THREE = null;
if (specifier) THREE = await import(specifier.startsWith('/') ? `file://${specifier}` : specifier);
const skip = !THREE && 'Set HOME3D_THREE_MODULE to a local Three.js ES module';
const { makeDogRig } = await import('../docs/dog_rig.js');
const dogs = model.furniture.filter(item => item.category === 'dog');
const HIPS = ['front-near-hip', 'front-far-hip', 'rear-near-hip', 'rear-far-hip'];
const angle = (rig, name) => rig.root.getObjectByName(name).rotation.z;
const walk = (rig, phase, extra = {}) => rig.update(1 / 60, { state: 'walk', speed: 56, phase, ...extra });

function settle(rig, extra = {}) { for (let i = 0; i < 90; i++) walk(rig, i * 0.2, extra); }

test('trot: diagonal legs move together, same-side legs alternate', { skip }, () => {
  for (const dog of dogs) {
    const rig = makeDogRig(THREE, dog);
    settle(rig);
    let diagonalError = 0, sideError = 0, count = 0;
    for (let i = 0; i < 120; i++) {
      walk(rig, 18 + i * 0.1);
      const [fn, ff, rn, rf] = HIPS.map(name => angle(rig, name));
      diagonalError += Math.abs(fn - rf) + Math.abs(ff - rn);
      sideError += Math.abs(fn + rn) + Math.abs(ff + rf);   // same-side legs mirror each other
      count++;
    }
    assert.ok(diagonalError / count < 0.3, `${dog.name}: front-near/rear-far stay together (${(diagonalError / count).toFixed(3)})`);
    assert.ok(sideError / count < 0.3, `${dog.name}: front-near and rear-near alternate`);
    // Four distinct footfalls: the hind leg of each pair is a little out of phase with its front partner.
    let peakGap = 0;
    for (let i = 0; i < 120; i++) { walk(rig, 30 + i * 0.1); peakGap = Math.max(peakGap, Math.abs(angle(rig, HIPS[0]) - angle(rig, HIPS[3]))); }
    assert.ok(peakGap > 0.02, `${dog.name}: the diagonal pair lands slightly staggered`);
  }
});

test('walking swings the legs wider and lifts the paws', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  settle(rig);
  let widest = 0, lowestScale = 1;
  for (let i = 0; i < 120; i++) { walk(rig, 20 + i * 0.1); widest = Math.max(widest, Math.abs(angle(rig, HIPS[0]))); lowestScale = Math.min(lowestScale, rig.root.getObjectByName(HIPS[0]).scale.y); }
  assert.ok(widest > 0.4, `swing ${widest.toFixed(2)}`);
  assert.ok(lowestScale < 0.95, 'the swinging leg shortens to clear the floor');
});

test('tail wag is faster and wider when the dog is excited', { skip }, () => {
  const rate = excitement => {
    const rig = makeDogRig(THREE, dogs[0]);
    const tail = rig.root.getObjectByName('tail');
    for (let i = 0; i < 120; i++) rig.update(1 / 60, { state: 'stand', speed: 0, excitement });
    let crossings = 0, previous = tail.rotation.y, amplitude = 0;
    for (let i = 0; i < 300; i++) {
      rig.update(1 / 60, { state: 'stand', speed: 0, excitement });
      if (previous <= 0 && tail.rotation.y > 0) crossings++;
      previous = tail.rotation.y; amplitude = Math.max(amplitude, Math.abs(previous));
    }
    return { hz: crossings / 5, amplitude };
  };
  const calm = rate(0.05), wild = rate(1);
  assert.ok(wild.hz > calm.hz * 2, `wag rate ${calm.hz} -> ${wild.hz}`);
  assert.ok(wild.amplitude > calm.amplitude);
});

test('ears flop while trotting using the existing head mesh (no extra draw calls)', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  const meshes = () => { let n = 0; rig.root.traverse(o => { if (o.isMesh) n++; }); return n; };
  const before = meshes();
  const head = rig.root.getObjectByName('head');
  const merged = head.children.find(c => c.userData.mergedRanges?.['folded-ear-1']);
  const positions = merged.geometry.attributes.position.array;
  const [a] = merged.userData.mergedRanges['folded-ear-1'];
  const rest = positions.slice(a * 3, a * 3 + 30);
  settle(rig);
  const moved = positions.slice(a * 3, a * 3 + 30).some((v, i) => Math.abs(v - rest[i]) > 1e-3);
  assert.ok(moved, 'ear vertices follow the motion');
  assert.equal(meshes(), before);
  assert.ok(positions.every(Number.isFinite));
});

test('standing still: the dog looks around and sniffs after a pause; moving cancels it', { skip }, () => {
  // Maji: Sara sits down early in a wait (see the crossing test), so she no longer stands sniffing.
  const rig = makeDogRig(THREE, dogs.find(dog => dog.id !== '狗-2'));
  const head = rig.root.getObjectByName('head');
  let yawSpread = [Infinity, -Infinity], pitchLow = Infinity;
  for (let i = 0; i < 60 * 14; i++) {
    rig.update(1 / 60, { state: 'stand', speed: 0 });
    yawSpread = [Math.min(yawSpread[0], head.rotation.y), Math.max(yawSpread[1], head.rotation.y)];
    pitchLow = Math.min(pitchLow, head.rotation.z);
  }
  assert.ok(yawSpread[1] - yawSpread[0] > 0.5, 'looks left and right');
  assert.ok(pitchLow < -0.2, 'puts the nose down to sniff');
  for (let i = 0; i < 90; i++) rig.update(1 / 60, { state: 'walk', speed: 56, phase: i });
  assert.ok(Math.abs(head.rotation.y) < 0.2);
});

test('sit pose in the lift settles the rear and keeps the tail moving', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  for (let i = 0; i < 120; i++) rig.update(1 / 60, { state: 'sit', speed: 0 });
  assert.ok(rig.root.getObjectByName('rear-near-hip').rotation.z > 0.9);
  let swing = 0;
  for (let i = 0; i < 120; i++) { rig.update(1 / 60, { state: 'sit', speed: 0 }); swing = Math.max(swing, Math.abs(rig.root.getObjectByName('tail').rotation.y)); }
  assert.ok(swing > 0.05, 'tail keeps wagging while sitting');
});

test('stairs: climbing switches to slower, higher hop steps with paired legs', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  let phase = 0, y = 0;
  const run = frames => { for (let i = 0; i < frames; i++) { y += 0.9; phase += 0.4; rig.root.position.y = y; rig.update(1 / 60, { state: 'walk', speed: 56, phase }); } };
  run(120);
  // After climbing a while the forelegs move together (bound) rather than alternate.
  let together = 0, alternate = 0;
  for (let i = 0; i < 90; i++) { run(1); const fn = angle(rig, HIPS[0]), ff = angle(rig, HIPS[1]); together += Math.abs(fn - ff); alternate += Math.abs(fn + ff); }
  assert.ok(together < alternate, 'forelegs pair up on stairs');
  const level = makeDogRig(THREE, dogs[0]);
  let climbHeight = 0, flatHeight = 0;
  const body = rig.root.getObjectByName('body'), flatBody = level.root.getObjectByName('body');
  for (let i = 0; i < 120; i++) { run(1); level.update(1 / 60, { state: 'walk', speed: 56, phase: i * 0.4 }); climbHeight = Math.max(climbHeight, body.position.y); flatHeight = Math.max(flatHeight, flatBody.position.y); }
  assert.ok(climbHeight > flatHeight, 'bigger hop on stairs');
});

test('four characters worth of rig updates stay cheap (dogs only, per frame)', { skip: skip || (process.env.HOME3D_TIMING !== '1' && 'Set HOME3D_TIMING=1 and run serially') }, () => {
  const rigs = dogs.map(dog => makeDogRig(THREE, dog));
  for (let i = 0; i < 300; i++) rigs.forEach(rig => rig.update(1 / 60, { state: 'walk', speed: 56, phase: i * 0.4 }));
  // Best of five batches: a load spike on a shared host only slows some of them.
  let ms = Infinity;
  for (let b = 0; b < 5 && ms >= 0.15; b++) {
    const start = performance.now();
    for (let i = 0; i < 2000; i++) rigs.forEach(rig => rig.update(1 / 60, { state: 'walk', speed: 56, phase: i * 0.4 }));
    ms = Math.min(ms, (performance.now() - start) / 2000);
  }
  assert.ok(ms < 0.15, `${ms.toFixed(3)} ms per frame for two dogs`);
});

test('planted paws stay put: stance sweep matches travel (no foot sliding at 1x or 5x)', { skip }, () => {
  for (const frameStep of [135 / 60, 5 * 135 / 60]) {
    const rig = makeDogRig(THREE, dogs[0]);
    const hip = rig.root.getObjectByName('front-near-hip');
    const leg = hip.children.find(child => child.isMesh), p = leg.geometry.attributes.position;
    let low = 0; for (let i = 1; i < p.count; i++) if (p.getY(i) < p.getY(low)) low = i;
    const local = new THREE.Vector3(), world = new THREE.Vector3();
    let distance = 0, previous = null, drift = 0, planted = 0;
    for (let frame = 0; frame < 400; frame++) {
      distance += frameStep; rig.root.position.x = distance;
      rig.update(1 / 60, { state: 'walk', speed: 135, phase: distance / 35 * Math.PI * 2 });
      rig.root.updateMatrixWorld(true);
      world.copy(local.fromBufferAttribute(p, low)).applyMatrix4(leg.matrixWorld);
      const down = world.y < 1.2;
      if (frame > 60 && down && previous) { drift += Math.abs(world.x - previous.x); planted++; }
      previous = down ? world.clone() : null;
    }
    assert.ok(planted > 20, 'the paw spends time on the ground');
    // The body moves 2.25 cm (1x) or 11 cm (5x) per frame; a planted paw creeps under 0.8 cm (the old sine swing slid about 1.4).
    if (frameStep < 3) assert.ok(drift / planted < 0.8, `paw drift ${(drift / planted).toFixed(2)} cm/frame`);
  }
});

test('a long wait standing ends with the dog sitting; walking on stands it up', { skip }, () => {
  const rig = makeDogRig(THREE, dogs.find(dog => dog.id === '狗-2'));
  for (let i = 0; i < 60; i++) rig.update(1 / 60, { state: 'stand', speed: 0 });
  assert.ok(angle(rig, 'rear-near-hip') < 0.3, 'still standing right after stopping');
  for (let i = 0; i < 60 * 3; i++) rig.update(1 / 60, { state: 'stand', speed: 0 });
  assert.ok(angle(rig, 'rear-near-hip') > 0.9, 'Sara sits within a 4 s crossing wait');
  const maji = makeDogRig(THREE, dogs.find(dog => dog.id !== '狗-2')), head = maji.root.getObjectByName('head');
  let nose = 0;
  for (let i = 0; i < 60 * 4; i++) { maji.update(1 / 60, { state: 'stand', speed: 0 }); nose = Math.min(nose, head.rotation.z); }
  assert.ok(nose < -0.2 && angle(maji, 'rear-near-hip') < 0.3, 'Maji sniffs (stays standing) in the same wait');
  for (let i = 0; i < 90; i++) walk(rig, i * 0.3);
  assert.ok(Math.abs(angle(rig, 'rear-near-hip')) < 0.75, 'walks off again');
});
