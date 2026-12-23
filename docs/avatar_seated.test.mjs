// R4: sitting, standing up, resting hands, the leash fist and the bend over a dog, measured on the real avatar
// through the real createAvatar pipeline (same harness as avatar_footplant.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';
const ANKLE = 4.72, DT = 1 / 60;

let env = null;
async function setup() {
  if (env) return env;
  const base = pathToFileURL(modulePath.replace(/build\/three\.module\.js$/, '')).href;
  const hooks = `export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base + 'build/three.module.js')},shortCircuit:true};` +
    `if(s.startsWith('three/addons/'))return{url:${JSON.stringify(base + 'examples/jsm/')}+s.slice(13),shortCircuit:true};return n(s,c);}`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  globalThis.ProgressEvent ??= class ProgressEvent extends Event { constructor(type, init) { super(type); Object.assign(this, init); } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (request, ...rest) => {
    const url = typeof request === 'string' ? request : request.url;
    return url.startsWith('file:') ? new Response(readFileSync(fileURLToPath(url)), { status: 200 }) : realFetch(request, ...rest);
  };
  const THREE = await import('three');
  const { createAvatar } = await import('./avatar_rig.js');
  env = { THREE, createAvatar };
  return env;
}

async function make() {
  const { THREE, createAvatar } = await setup();
  const avatar = createAvatar({ THREE, scene: new THREE.Scene(), onError: (e) => { throw e; } });
  await avatar.load();
  const bone = (name) => { let found; avatar.root.traverse((n) => { if (n.isBone && n.name.toLowerCase() === name) found = n; }); return found; };
  const at = (name) => { avatar.root.updateMatrixWorld(true); return bone(name).getWorldPosition(new THREE.Vector3()); };
  const stand = (frames = 60, extra = {}) => { for (let i = 0; i < frames; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, ...extra }); };
  const sit = (seat, frames = 120) => { for (let i = 0; i < frames; i++) avatar.update({ x: 0, z: 0, yaw: 0, seated: true, seatOffset: seat - 40, visible: true, dt: DT }); };
  const rise = (frames = 120, extra = {}) => { for (let i = 0; i < frames; i++) avatar.update({ x: 0, z: 0, yaw: 0, seated: false, visible: true, dt: DT, ...extra }); };
  return { THREE, avatar, bone, at, stand, sit, rise };
}

for (const [name, seat] of [['daybed', 41], ['chair', 45], ['armchair', 47], ['woodchair', 50.5], ['foldchair', 53.5]]) {
  test(`seated on the ${name} (${seat} cm): hips on the cushion, shoes on the floor, hands on the thighs`, { skip }, async () => {
    const { avatar, at, stand, sit } = await make();
    stand(); sit(seat);
    const socket = (at('upperlegl').y + at('upperlegr').y) / 2;
    assert.ok(Math.abs(socket - (seat + 8.4)) < 1.0, `hip sockets ${socket.toFixed(1)} should sit about 8 cm above the ${seat} cm seat top`);
    for (const side of ['l', 'r']) {
      assert.ok(Math.abs(at('foot' + side).y - ANKLE) < 0.3, `foot ${side} at the floor, got ${at('foot' + side).y.toFixed(2)}`);
      const hip = at('upperleg' + side), knee = at('lowerleg' + side), foot = at('foot' + side);
      assert.ok(Math.abs(hip.distanceTo(knee) - 29.1) < 0.6, 'thigh keeps its length');
      assert.ok(Math.abs(knee.distanceTo(foot) - 45.6) < 0.8, `shin keeps its length (${knee.distanceTo(foot).toFixed(1)})`);
      // thighs run level for a seat as high as the shin allows, and slope down (not up) to the knee on a tall seat
      const slope = Math.atan2(hip.y - knee.y, Math.hypot(hip.x - knee.x, hip.z - knee.z)) * 180 / Math.PI;
      assert.ok(slope > -12 && slope < 30, `thigh slope ${slope.toFixed(1)} deg`);
      assert.ok(knee.y - ANKLE <= 45.9, 'the knee is within one shin length of the floor');
    }
    // palms lie on the top of the thighs, not beside them or in the air
    for (const side of ['l', 'r']) {
      const palm = at('palm' + side), hip = at('upperleg' + side), knee = at('lowerleg' + side);
      const mid = hip.clone().lerp(knee, 0.5);
      assert.ok(Math.abs(palm.x - mid.x) < 5, `${side} palm over the thigh (dx ${(palm.x - mid.x).toFixed(1)})`);
      assert.ok(palm.y - mid.y > 4 && palm.y - mid.y < 14, `${side} palm height above the thigh centre ${(palm.y - mid.y).toFixed(1)}`);
    }
    assert.equal(avatar.root.getObjectByName('hike-pack')?.visible ?? false, false, 'the pack is off while seated');
  });
}

test('sitting down eases over about 0.7 s: no jumps in the hips, the feet or the hands', { skip }, async () => {
  const { THREE, avatar, at, stand } = await make();
  stand(90);
  const prev = {}, worst = { hips: 0, footl: 0, footr: 0, palml: 0 }, hipsY = [];
  const names = Object.keys(worst);
  for (let i = 0; i < 70; i++) {
    avatar.update({ x: 0, z: 0, yaw: 0, seated: true, seatOffset: 6, visible: true, dt: DT });
    for (const n of names) {
      const p = at(n);
      if (prev[n] && i > 2) worst[n] = Math.max(worst[n], p.distanceTo(prev[n]));
      prev[n] = p;
    }
    hipsY.push(at('hips').y);
  }
  assert.ok(worst.hips < 2.2, `hips step ${worst.hips.toFixed(2)} cm per frame`);
  assert.ok(worst.footl < 1.2 && worst.footr < 1.2, `feet step ${worst.footl.toFixed(2)} / ${worst.footr.toFixed(2)} cm per frame`);
  assert.ok(worst.palml < 2.5, `hand step ${worst.palml.toFixed(2)} cm per frame`);
  const total = hipsY[0] - hipsY.at(-1), reached = hipsY.findIndex((y) => hipsY[0] - y > 0.95 * total);
  assert.ok(total > 15, `the hips come down ${total.toFixed(1)} cm`);
  assert.ok(reached * DT > 0.3 && reached * DT < 0.8, `95 % of the way down after ${(reached * DT).toFixed(2)} s`);
});

test('standing up: the feet stay where they were planted, the hips rise smoothly and the pack returns late', { skip }, async () => {
  const { THREE, avatar, at, stand, sit, bone } = await make();
  stand(60); sit(46);
  const f0 = [at('footl'), at('footr')];
  const prev = {}, worst = { hips: 0, palml: 0 };
  const pack = avatar.root.getObjectByName('hike-pack');
  let packBack = -1;
  for (let i = 0; i < 90; i++) {
    avatar.update({ x: 0, z: 0, yaw: 0, seated: false, visible: true, dt: DT });
    for (const n of Object.keys(worst)) { const p = at(n); if (prev[n]) worst[n] = Math.max(worst[n], p.distanceTo(prev[n])); prev[n] = p; }
    if (packBack < 0 && pack?.visible) packBack = i;
    const feet = [at('footl'), at('footr')];
    for (let k = 0; k < 2; k++) {
      assert.ok(Math.abs(feet[k].y - ANKLE) < 0.3, 'feet stay on the floor while rising');
      if (i < 40) assert.ok(feet[k].distanceTo(f0[k]) < 1.5, `foot ${k} jumped ${feet[k].distanceTo(f0[k]).toFixed(1)} cm at frame ${i}`);
    }
  }
  assert.ok(worst.hips < 1.5, `hips step ${worst.hips.toFixed(2)} cm per frame (no snap when the seat releases)`);
  assert.ok(worst.palml < 2.0, `hand step ${worst.palml.toFixed(2)} cm per frame`);
  assert.ok(packBack < 0 || packBack * DT > 0.3, 'the pack is not shown while the torso is still in the chair');
});

test('a hand that holds a leash closes into a fist around the grip point (0, .18, 0)', { skip }, async () => {
  const { THREE, avatar, bone } = await make();
  const grip = (hold) => {
    for (let i = 0; i < 90; i++) avatar.update({ x: 0, z: -i * 2, yaw: 0, walking: true, walkDistance: i * 2.25, visible: true, dt: DT, holdLeash: hold });
    avatar.root.updateMatrixWorld(true);
    const palm = bone('palml'), tip = bone('fseg-l-1-c').localToWorld(new THREE.Vector3(0, 0.08, 0));
    return palm.worldToLocal(tip);
  };
  const open = grip(false), fist = grip(true);
  // fingertips fold towards the palm face (-Z of Palm space): the tip comes back towards the grip point
  const openLocal = open, fistLocal = fist;
  assert.ok(fistLocal.z < -0.05 && fistLocal.y < openLocal.y - 0.2 && fistLocal.distanceTo(new THREE.Vector3(0, 0.18, 0)) < 0.2, `fingers close into a fist (${JSON.stringify(openLocal)} -> ${JSON.stringify(fistLocal)})`);
  // the grip point stays in the hand: a palm or finger vertex lies within 2.5 cm of it in every frame of a turn
  const baked = avatar.root.getObjectByName('outfit-baked'), v = new THREE.Vector3();
  const handVertices = baked.userData.parts.filter((p) => p.name.startsWith('outfit-finger-l-') || p.name === 'outfit-smooth-hand-l');
  let worst = 0;
  for (let i = 0; i < 90; i++) {
    avatar.update({ x: 0, z: -200 - i, yaw: Math.sin(i / 14) * 0.9, walking: true, walkDistance: 600 + i * 2.25, visible: true, dt: DT, holdLeash: true });
    avatar.root.updateMatrixWorld(true);
    baked.skeleton.update();
    const point = bone('palml').localToWorld(new THREE.Vector3(0, 0.18, 0));
    let near = Infinity;
    for (const part of handVertices) {
      for (let k = part.vertexStart; k < part.vertexStart + part.vertexCount; k++) {
        v.fromBufferAttribute(baked.geometry.attributes.position, k); baked.applyBoneTransform(k, v); v.applyMatrix4(baked.matrixWorld);
        near = Math.min(near, v.distanceTo(point));
      }
    }
    worst = Math.max(worst, near);
  }
  assert.ok(worst < 2.5, `the leash grip point stays within ${worst.toFixed(1)} cm of the fist`);
});

test('R5 petting a low dog: one knee down, back fairly upright, head up at the dog, free hand on the thigh', { skip }, async () => {
  const { THREE, avatar, bone } = await make();
  const target = new THREE.Vector3(0, 40.4, -38), dogs = [{ x: 0, y: -52 }];
  for (let i = 0; i < 60; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, dogs });
  let age = 0;
  for (let i = 0; i < 150; i++) { age += DT; avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, dogs, play: { phase: 'pet', age, bend: Math.min(1, age / 0.52), weight: 1, target } }); }
  avatar.root.updateMatrixWorld(true);
  const pitchOf = (name) => {
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(bone(name).getWorldQuaternion(new THREE.Quaternion()));
    return Math.atan2(f.y, Math.hypot(f.x, f.z)) * 180 / Math.PI;
  };
  const world = (name) => bone(name).getWorldPosition(new THREE.Vector3());
  // R4 pitched the torso about -49 deg with the head near -45 (a strained squat); R5 hinges less and keeps the head up.
  assert.ok(pitchOf('torso') > -35 && pitchOf('torso') < -10, `torso pitch ${pitchOf('torso').toFixed(0)} deg`);
  assert.ok(pitchOf('head') > -40 && pitchOf('head') < -8, `head pitch ${pitchOf('head').toFixed(0)} deg (looks down at the dog, not at the floor)`);
  // Owner 12/24: the right knee goes down, the left one stays up for the free hand to rest on.
  assert.ok(Math.abs(world('footl').y - ANKLE) < 0.3, 'the front foot stays planted');
  assert.ok(world('footr').y < 12 && world('lowerlegr').y < 12, 'the trailing knee and foot are down at the floor');
  const palm = world('palmr');
  assert.ok(palm.distanceTo(target) < 10 && palm.y > 36, `the reaching hand meets the dog (${palm.distanceTo(target).toFixed(1)} cm from the target)`);
  const hip = world('upperlegl'), knee = world('lowerlegl'), free = world('palml');
  const along = new THREE.Vector3().subVectors(knee, hip), t = Math.max(0, Math.min(1, new THREE.Vector3().subVectors(free, hip).dot(along) / along.lengthSq()));
  const gap = free.distanceTo(hip.clone().addScaledVector(along, t));
  assert.ok(gap < 14, `the free hand rests on the raised thigh (${gap.toFixed(1)} cm from it)`);
});

test('R5 armchair: the hands move from the thighs onto the arm rests, and back when the seat has none', { skip }, async () => {
  const { avatar, at, stand } = await make();
  stand();
  const run = (arms, frames) => { for (let i = 0; i < frames; i++) avatar.update({ x: 0, z: 0, yaw: 0, seated: true, seatOffset: 7, seatArms: arms, visible: true, dt: DT }); };
  const rests = { half: 32.5, top: 64.5 };
  run(undefined, 120);
  const bare = at('palml'), bareR = at('palmr');
  run(rests, 120);
  for (const [name, sign] of [['palml', 1], ['palmr', -1]]) {
    const p = at(name), elbow = at(name.replace('palm', 'lowerarm')), shoulder = at(name.replace('palm', 'upperarm'));
    assert.ok(Math.abs(Math.abs(p.x) - rests.half) < 8, `${name} sits on the arm rest line (x ${p.x.toFixed(1)})`);
    assert.ok(Math.abs(p.y - rests.top) < 6, `${name} height ${p.y.toFixed(1)} vs rest top ${rests.top}`);
    assert.ok(elbow.y < shoulder.y - 8, `${name} elbow hangs below the shoulder`);
    assert.ok(Math.abs(p.x - elbow.x) < 25, 'the forearm is not flung out sideways');
  }
  assert.ok(Math.abs(at('palml').x) > Math.abs(bare.x) + 5 && Math.abs(at('palmr').x) > Math.abs(bareR.x) + 5, `hands moved outward from the thighs (x ${bare.x.toFixed(1)} -> ${at('palml').x.toFixed(1)})`);
  run(undefined, 120);
  assert.ok(at('palml').distanceTo(bare) < 3, 'with no arm rests the hands return to the thighs');
});

test('R5 fist: each finger has its own bone chain and curls independently', { skip }, async () => {
  const { THREE, avatar, bone } = await make();
  const segs = [];
  avatar.root.traverse((n) => { if (n.isBone && /^fseg-l-\d-[abc]$/.test(n.name)) segs.push(n.name); });
  assert.equal(segs.length, 12, 'four fingers x three joints on the left hand');
  assert.ok(segs.includes('fseg-l-0-c') && segs.includes('fseg-l-3-a'));
  const rest = {}; for (const n of segs) rest[n] = bone(n).quaternion.clone();
  avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, holdLeash: true });
  for (let i = 0; i < 60; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, walking: true, walkDistance: i * 2, holdLeash: true });
  const curl = (n) => bone(n).quaternion.angleTo(rest[n]);
  for (const n of ['fseg-l-0-a', 'fseg-l-1-b', 'fseg-l-2-c', 'fseg-l-3-a']) assert.ok(curl(n) > 0.2, `${n} curls (${curl(n).toFixed(2)} rad)`);
  assert.ok(Math.abs(curl('fseg-l-0-a') - curl('fseg-l-3-a')) > 0.03, 'index and little finger curl by different amounts');
  assert.ok(THREE);
});

test('R4 rig wiring: eased sit, seated pass, resting hands, fist and bend gaze are in the rig', () => {
  const rig = readFileSync(new URL('./avatar_rig.js', import.meta.url), 'utf8');
  assert.match(rig, /SIT_TIME = 0\.7/);
  assert.match(rig, /gait\.sit\(sitE,/);
  assert.match(rig, /style: 'rest'/);
  assert.match(rig, /LEASH_FIST/);
  assert.match(rig, /bendK/);
  assert.match(rig, /gearWanted\.pack && !seated && sitE < 0\.25/);
});

test('seated, his elbows rest by his sides with the hands towards the knees, not akimbo (12/22)', { skip }, async () => {
  for (const seat of [41, 45, 53.5]) {
    const { avatar, at, stand, sit } = await make();
    stand(); sit(seat);
    for (const side of ['l', 'r']) {
      const shoulder = at('upperarm' + side), elbow = at('lowerarm' + side), palm = at('palm' + side);
      const knee = at('lowerleg' + side), spread = Math.abs(elbow.x) - Math.abs(shoulder.x);
      // Hands half way up the thigh left 20-21 cm to the knee and pushed the elbows 2-10 cm wider.
      assert.ok(Math.hypot(palm.x - knee.x, palm.z - knee.z) < 16, `${seat} cm ${side}: hand towards the knee`);
      assert.ok(spread < (seat < 45 ? 8.7 : 6.2), `${seat} cm ${side}: elbow ${spread.toFixed(1)} cm outside the shoulder`);
    }
    avatar.hide();
  }
});
