// R6: indoor bodyweight workout. The routine timeline, the eased transitions, and the real avatar through createAvatar
// (feet planted in squat and lunge, palms on the floor in push-up and plank, a straight plank line, nothing under the floor).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createExercise, ROUTINE, SPACE, TRANSITION, moveLength, standPose, makePose, movePose } from './avatar_exercise.js';
import { areaClear, workoutSpots } from './fpv_workout.js';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';
const DT = 1 / 60;
const TOTAL = ROUTINE.reduce((sum, move) => sum + moveLength(move) + TRANSITION, 0);

// ---- the routine, without any 3D ----
function run(exercise, seconds, each) {
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) { const state = exercise.update(DT); each?.(state, i); }
}

test('the routine loops squat x10, push-up x8, jacks x12, lunge 6 a side, plank 15 s, rest', () => {
  assert.deepEqual(ROUTINE.map((m) => m.id), ['squat', 'pushup', 'jacks', 'lunge', 'plank', 'rest']);
  assert.deepEqual(ROUTINE.slice(0, 4).map((m) => m.reps), [10, 8, 12, 12]);
  assert.equal(ROUTINE[3].perSide, 6);
  assert.equal(ROUTINE[4].seconds, 15);
  const ex = createExercise(); ex.start();
  const seen = new Map(), order = [];
  let loops = 0;
  run(ex, TOTAL * 2 + 1, (s) => {
    if (!s.label) return;
    if (!order.length || order.at(-1) !== s.move) order.push(s.move);
    seen.set(s.move, [...(seen.get(s.move) ?? []), s.label]);
    loops = s.loops;
  });
  assert.deepEqual(order.slice(0, 7), ['squat', 'pushup', 'jacks', 'lunge', 'plank', 'rest', 'squat']);
  assert.ok(loops >= 1, 'the routine loops');
  const labels = (id) => [...new Set(seen.get(id))];
  assert.deepEqual(labels('squat').slice(0, 10), Array.from({ length: 10 }, (_, i) => `深蹲 Squat ${i + 1}/10`));
  assert.equal(labels('squat').length, 10);
  assert.deepEqual(labels('pushup').slice(0, 8), Array.from({ length: 8 }, (_, i) => `伏地挺身 Push-up ${i + 1}/8`));
  assert.equal(labels('jacks').length, 12);
  assert.equal(labels('jacks').at(-1), '開合跳 Jumping Jacks 12/12');
  // lunge: 6 a side, left and right alternate
  const lunge = labels('lunge').slice(0, 12);
  assert.equal(lunge.length, 12);
  assert.deepEqual(lunge.map((l) => l.match(/（(.)）/)[1] + l.match(/(\d)\//)[1]), ['左1', '右1', '左2', '右2', '左3', '右3', '左4', '右4', '左5', '右5', '左6', '右6']);
  assert.deepEqual(labels('plank').slice(0, 15), Array.from({ length: 15 }, (_, i) => `平板支撐 Plank ${i} s`));
  assert.equal(labels('plank').length, 15);
  assert.equal(labels('rest')[0], '伸展休息 Stretch & Rest 0 s');
});

test('every move change eases over 0.7 s: no snap, and the pose never jumps more than a few cm a frame', () => {
  assert.ok(TRANSITION >= 0.5 && TRANSITION <= 0.7);
  const ex = createExercise(); ex.start();
  const prev = makePose(), cur = makePose();
  const flat = (p) => [p.pf, p.pu, p.trunk * 50, p.headUp * 30, ...p.feet.flatMap((f) => [f.s, f.f, f.u, f.toe * 12]), ...p.hands.flatMap((h) => [h.s, h.f, h.u])];
  let before = null, maxStep = 0, changes = 0, move = null, sinceChange = 99, worstEnter = 0;
  run(ex, TOTAL + 2, (s) => {
    const now = flat(s.pose);
    if (before) {
      const step = Math.max(...now.map((v, i) => Math.abs(v - before[i])));
      maxStep = Math.max(maxStep, step);
      if (s.move !== move) { changes += 1; sinceChange = 0; }
      // right after a change the pose moves by almost nothing (eased in)
      if (sinceChange <= 3) worstEnter = Math.max(worstEnter, step);
    }
    sinceChange += 1; move = s.move; before = now;
  });
  assert.ok(changes >= 6, `${changes} move changes`);
  assert.ok(maxStep < 10, `largest one-frame pose change (the 1 s jacks reps are the fastest) ${maxStep.toFixed(2)} cm`);
  assert.ok(worstEnter < 2, `the first frames of a new move change the pose by ${worstEnter.toFixed(2)} cm at most`);
  void prev; void cur;
});

test('stop eases back to standing over 0.7 s, switches off, and a new start begins at squat 1/10', () => {
  const ex = createExercise(); ex.start();
  run(ex, 6);
  assert.equal(ex.state.active, true);
  ex.stop();
  let ended = -1, labelWhileEnding = null;
  const stand = standPose();
  run(ex, 1.2, (s, i) => { if (!s.active && ended < 0) ended = i; if (s.ending) labelWhileEnding = s.label; });
  assert.ok(ended >= 0 && ended * DT <= TRANSITION + 0.1 && ended * DT >= TRANSITION - 0.1, `eased out over ${(ended * DT).toFixed(2)} s`);
  assert.equal(labelWhileEnding, '', 'no move name while easing out');
  assert.equal(ex.state.active, false);
  assert.equal(ex.running, false);
  // it ended on the standing pose (copied by the last frame before it switched off)
  const s = ex.update(DT);
  assert.equal(s.label, '');
  ex.start();
  const first = ex.update(DT);
  assert.equal(first.label, '深蹲 Squat 1/10');
  assert.ok(Math.abs(first.pose.pu - stand.pu) < 0.5 && Math.abs(first.pose.hands[0].u - stand.hands[0].u) < 0.5, 'resuming starts from standing');
  // a stop in the middle of a plank also ends cleanly
  const ex2 = createExercise({ routine: [ROUTINE[4]] }); ex2.start(); run(ex2, 4); ex2.stop();
  let last = null; run(ex2, 1, (st) => { last = st.pose.pu; });
  assert.ok(Math.abs(last - stand.pu) < 0.01, `plank pose eases back to standing (hip ${last})`);
});

test('the pose of every move stays inside the body: hip-to-ankle within the leg, shoulder-to-hand within the arm', () => {
  for (const move of ROUTINE) {
    const pose = makePose();
    for (let t = 0; t < Math.min(moveLength(move), 12); t += 0.05) {
      movePose(pose, move, t);
      for (let i = 0; i < 2; i++) {
        const foot = pose.feet[i];
        const reach = Math.hypot(foot.s - (i ? -8.4 : 8.4), foot.f - pose.pf, foot.u - pose.pu);
        assert.ok(reach <= 74.65 + 0.5, `${move.id} t=${t.toFixed(2)}: ankle ${i} is ${reach.toFixed(1)} cm from the hip socket`);
        assert.ok(foot.u >= 4.7, `${move.id}: ankle above the floor`);
        assert.ok(pose.hands[i].u >= 2.7, `${move.id}: hand above the floor`);
      }
    }
  }
});

// ---- where there is room ----
test('the workout needs a clear 1.0 x 2.2 m patch: used where he stands, otherwise the nearest open floor', () => {
  const open = () => true;
  assert.ok(areaClear(open, 0, 0, 0));
  const wall = (x, y) => !(x > -40 && x < 40 && y < -120 && y > -140);   // a bar across the way ahead
  assert.equal(areaClear(wall, 0, 0, 0), false, 'a blocked patch is refused');
  assert.ok(areaClear(wall, 0, 0, Math.PI), 'turned round the same spot is clear');
  const spots = workoutSpots(open, 100, 100, 0);
  assert.equal(spots.length, 1); assert.equal(spots[0].distance, 0);
  // a small room: a 150 x 150 corner is too small anywhere nearby, the big hall further on is fine
  const hall = (x, y) => (x >= 0 && x <= 150 && y >= 0 && y <= 150) || (x >= 300 && x <= 700 && y >= 0 && y <= 400);
  const near = workoutSpots(hall, 75, 75, 0, { maxRadius: 600 });
  assert.ok(near.length > 0 && near[0].x >= 300 - 1e-6, `the first open patch is in the hall (${near[0]?.x}, ${near[0]?.y})`);
  for (const spot of near) assert.ok(areaClear(hall, spot.x, spot.y, spot.yaw), 'every offered spot is really clear');
  assert.deepEqual(workoutSpots((x, y) => x >= 0 && x <= 120 && y >= 0 && y <= 120, 60, 60, 0), [], 'no patch at all');
  assert.ok(SPACE.ahead >= 180 && SPACE.half >= 50);
});

test('wiring: the HUD has a 健身 / 停止健身 button with aria-pressed, fpv.js starts and stops it', () => {
  const hud = readFileSync(new URL('./fpv_hud.js', import.meta.url), 'utf8');
  const fpv = readFileSync(new URL('./fpv.js', import.meta.url), 'utf8');
  assert.match(hud, /workout:'健身'/);
  assert.match(hud, /停止健身/);
  assert.match(hud, /workout:\{ label:workout \? '停止健身' : '健身', pressed:workout \}/);
  assert.match(hud, /workout = ''/, 'the HUD status takes the move and count');
  assert.match(fpv, /workout:\(\) => toggleWorkout\(\)/);
  assert.match(fpv, /workoutGo:\(id\)/);
  assert.match(fpv, /events\.setAvatarEnabled\(true\)/, 'first person switches to third person');
  assert.match(fpv, /events\.setCrouched\(false\)/, 'stands up first');
  assert.match(fpv, /exerciseSpots\(/);
  assert.match(fpv, /events\.dogViewEnabled\(\)/);
  assert.match(fpv, /exercise:exState\.active/);
  assert.match(fpv, /hud\.update\(\{workout:workoutLabel/);
});

// ---- the real avatar ----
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
  const at = (name) => bone(name).getWorldPosition(new THREE.Vector3());
  const palmFace = (side) => bone('palm' + side).localToWorld(new THREE.Vector3(0, 0.2, -0.075));
  const meshes = []; avatar.root.traverse((n) => { if (n.isSkinnedMesh) meshes.push(n); });
  const v = new THREE.Vector3();
  const lowest = () => { avatar.root.updateMatrixWorld(true); let m = Infinity; for (const mesh of meshes) { mesh.skeleton.update(); const p = mesh.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); if (v.y < m) m = v.y; } } return m; };
  for (let i = 0; i < 60; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT });
  return { THREE, avatar, bone, at, palmFace, lowest, idleLow: lowest() };
}
/** Run one move alone and call `each(state, seconds into the reps)` every frame once its 0.7 s lead-in is over. */
function playMove(rig, id, seconds, each) {
  const move = ROUTINE.find((m) => m.id === id);
  const ex = createExercise({ routine: [{ ...move, reps: move.reps ?? 1, seconds: move.seconds ?? undefined }] }); ex.start();
  const frames = Math.round((Math.min(seconds, moveLength(move)) + TRANSITION) / DT);
  for (let i = 0; i < frames; i++) {
    const s = ex.update(DT);
    rig.avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, exercise: s.active ? { pose: s.pose } : null });
    rig.avatar.root.updateMatrixWorld(true);
    if (i * DT > TRANSITION + 0.1) each(s, i * DT - TRANSITION);   // seconds into the reps, after the lead-in
  }
}
const drift = (points) => {
  const mean = points.reduce((a, p) => a.add(p), points[0].clone().multiplyScalar(0)).multiplyScalar(1 / points.length);
  return Math.max(...points.map((p) => Math.hypot(p.x - mean.x, p.z - mean.z)));
};

test('squat: both heels stay planted (< 2 cm) and flat, knees track over the toes, he sinks and rises', { skip }, async () => {
  const rig = await make();
  const feet = [[], []], hips = [];
  let kneeGap = 0;
  playMove(rig, 'squat', 10, (s) => {
    feet[0].push(rig.at('footl')); feet[1].push(rig.at('footr'));
    for (const f of feet) assert.ok(Math.abs(f.at(-1).y - 4.72) < 0.35, `ankle ${f.at(-1).y.toFixed(2)} stays at heel height`);
    hips.push((rig.at('upperlegl').y + rig.at('upperlegr').y) / 2);
    for (const side of ['l', 'r']) kneeGap = Math.max(kneeGap, Math.abs(rig.at('lowerleg' + side).x - rig.at('foot' + side).x));
  });
  assert.ok(drift(feet[0]) < 2 && drift(feet[1]) < 2, `foot drift ${drift(feet[0]).toFixed(2)} / ${drift(feet[1]).toFixed(2)} cm`);
  assert.ok(Math.max(...hips) - Math.min(...hips) > 28, `hips travel ${(Math.max(...hips) - Math.min(...hips)).toFixed(0)} cm`);
  assert.ok(kneeGap < 6, `knees stay within ${kneeGap.toFixed(1)} cm of the line of the feet`);
});

test('lunge: the planted feet do not slide (< 2 cm), the front foot alternates, nothing digs in', { skip }, async () => {
  const rig = await make();
  const plant = { front: [[], []], rear: [[], []] };
  const reps = [];
  playMove(rig, 'lunge', 7 * 3.4, (s, t) => {
    const rep = Math.min(11, Math.floor((t + 0.0) / 3.4));
    const p = (t % 3.4) / 3.4;
    const front = rep % 2, rear = 1 - front, names = ['footl', 'footr'];
    if (p > 0.32 && p < 0.68) { (plant.front[front] ??= []).push(rig.at(names[front])); }
    if (p > 0.02 && p < 0.98) { (plant.rear[rear] ??= []).push(rig.at(names[rear])); }
    if (Math.abs(p - 0.5) < 0.006 && !reps.some((r) => r.rep === rep)) reps.push({ rep, front, z: [rig.at('footl').z, rig.at('footr').z] });
  });
  // one planted stretch per rep: group by rep through the sample counts
  assert.ok(reps.length >= 2, 'sampled the bottom of at least two reps');
  for (const r of reps) {
    const frontZ = r.z[r.front], rearZ = r.z[1 - r.front];
    assert.ok(rearZ - frontZ > 45, `rep ${r.rep}: front foot is ${(rearZ - frontZ).toFixed(0)} cm ahead of the rear foot`);   // forward is -z at yaw 0
  }
  assert.deepEqual(reps.slice(0, 2).map((r) => r.front), [0, 1], 'left then right');
});

test('lunge feet planted: split into reps, each planted stretch moves less than 2 cm', { skip }, async () => {
  const rig = await make();
  const stretch = {};
  playMove(rig, 'lunge', 5 * 3.4, (s, t) => {
    const rep = Math.floor(t / 3.4), p = (t % 3.4) / 3.4, front = rep % 2, rear = 1 - front, names = ['footl', 'footr'];
    if (p > 0.32 && p < 0.68) (stretch[`f${rep}`] ??= []).push(rig.at(names[front]));
    if (p > 0.02 && p < 0.98) (stretch[`r${rep}`] ??= []).push(rig.at(names[rear]));
  });
  const keys = Object.keys(stretch);
  assert.ok(keys.length >= 6);
  for (const key of keys) {
    if (key[0] === 'f') { assert.ok(drift(stretch[key]) < 2, `${key} drifts ${drift(stretch[key]).toFixed(2)} cm`); continue; }
    // The rear heel rises onto the toes (owner 12/21): the ankle rolls forward over the
    // pinned toe tip (pinned in avatar_standing), so only its sideways drift must stay small.
    const xs = stretch[key].map((p) => p.x), zs = stretch[key].map((p) => p.z);
    assert.ok(Math.max(...xs) - Math.min(...xs) < 2, `${key} slides sideways`);
    assert.ok(Math.max(...zs) - Math.min(...zs) < 16, `${key} rolls ${(Math.max(...zs) - Math.min(...zs)).toFixed(1)} cm`);
  }
});

test('push-up and plank: palms on the floor (< 2 cm), straight line shoulder-hip-ankle (< 8 deg)', { skip }, async () => {
  const rig = await make();
  let worst = 0, line = 0, hipY = [];
  const run = (id, seconds) => playMove(rig, id, seconds, () => {
    for (const side of ['l', 'r']) worst = Math.max(worst, Math.abs(rig.palmFace(side).y));
    const shoulder = rig.at('upperarml').add(rig.at('upperarmr')).multiplyScalar(0.5);
    const hip = rig.at('upperlegl').add(rig.at('upperlegr')).multiplyScalar(0.5);
    const ankle = rig.at('footl').add(rig.at('footr')).multiplyScalar(0.5);
    hipY.push(hip.y);
    const a = shoulder.sub(hip).normalize(), b = hip.clone().sub(ankle).normalize();
    line = Math.max(line, Math.acos(Math.min(1, a.dot(b))) * 180 / Math.PI);
  });
  run('pushup', 8 * 2.8);
  assert.ok(worst < 2, `push-up: palm face ${worst.toFixed(2)} cm off the floor`);
  assert.ok(line < 8, `push-up line bends ${line.toFixed(1)} deg`);
  assert.ok(Math.max(...hipY) - Math.min(...hipY) > 12, 'the body goes down and up ' + (Math.max(...hipY) - Math.min(...hipY)).toFixed(1) + ' n=' + hipY.length);
  worst = 0; line = 0; hipY = [];
  run('plank', 15);
  assert.ok(worst < 2, `plank: palm face ${worst.toFixed(2)} cm off the floor`);
  assert.ok(line < 8, `plank line bends ${line.toFixed(1)} deg`);
  assert.ok(Math.max(...hipY) - Math.min(...hipY) < 3, 'the plank holds still');
});

test('jumping jacks: arms and legs open together, with a small hop', { skip }, async () => {
  const rig = await make();
  let spreadMax = 0, spreadMin = 999, handMax = 0, handMin = 999, hop = 0;
  playMove(rig, 'jacks', 12, () => {
    const spread = Math.abs(rig.at('footl').x - rig.at('footr').x);
    const hands = (rig.at('palml').y + rig.at('palmr').y) / 2;
    spreadMax = Math.max(spreadMax, spread); spreadMin = Math.min(spreadMin, spread);
    handMax = Math.max(handMax, hands); handMin = Math.min(handMin, hands);
    hop = Math.max(hop, rig.at('footl').y - 4.72, rig.at('footr').y - 4.72);
    // in sync: wide legs go with raised arms
    if (spread > 55) assert.ok(hands > 120, `legs open (${spread.toFixed(0)}) with the hands at ${hands.toFixed(0)}`);
    if (spread < 22) assert.ok(hands < 100, `legs closed (${spread.toFixed(0)}) with the hands at ${hands.toFixed(0)}`);
  });
  assert.ok(spreadMax > 60 && spreadMin < 22, `feet ${spreadMin.toFixed(0)}..${spreadMax.toFixed(0)} cm apart`);
  assert.ok(handMax > 165 && handMin < 100, `hands ${handMin.toFixed(0)}..${handMax.toFixed(0)} cm high`);
  assert.ok(hop > 3 && hop < 9, `hop ${hop.toFixed(1)} cm`);
});

test('nothing goes below the floor in any move or transition (same sole depth as standing)', { skip }, async () => {
  const rig = await make();
  const ex = createExercise(); ex.start();
  let low = Infinity, at = '';
  for (let i = 0; i < Math.round((TOTAL + 2) / DT); i++) {
    const s = ex.update(DT);
    rig.avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, exercise: s.active ? { pose: s.pose } : null });
    if (i % 12 === 0) { const m = rig.lowest(); if (m < low) { low = m; at = s.label; } }
  }
  assert.ok(low > rig.idleLow - 0.4, `lowest point ${low.toFixed(2)} cm during ${at}, standing ${rig.idleLow.toFixed(2)}`);
});

test('the exercise pose fades in and out over 0.3 s; after it ends he is back to the idle pose', { skip }, async () => {
  const rig = await make();
  const before = rig.at('palml').clone();
  const ex = createExercise(); ex.start();
  let maxStep = 0, last = before.clone();
  for (let i = 0; i < 90; i++) { const s = ex.update(DT); rig.avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, exercise: s.active ? { pose: s.pose } : null }); const p = rig.at('palml'); maxStep = Math.max(maxStep, p.distanceTo(last)); last = p; }
  ex.stop();
  for (let i = 0; i < 120; i++) { const s = ex.update(DT); rig.avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, exercise: s.active ? { pose: s.pose } : null }); const p = rig.at('palml'); maxStep = Math.max(maxStep, p.distanceTo(last)); last = p; }
  for (let i = 0; i < 40; i++) rig.avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT });
  assert.ok(maxStep < 4, `the hand moves at most ${maxStep.toFixed(2)} cm a frame`);
  assert.ok(rig.at('palml').distanceTo(before) < 4, 'idle again');
  assert.ok(Math.abs(rig.lowest() - rig.idleLow) < 0.5, 'standing on the floor again');
});

test('the avatar keeps its budget: no new meshes, still under 25k triangles', { skip }, async () => {
  const rig = await make();
  let triangles = 0;
  rig.avatar.root.traverse((n) => { if (n.isMesh && n.visible) triangles += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3; });
  assert.ok(triangles < 25000, `${triangles} triangles`);
});

test('R7: the hands never touch the head in any move or transition (palms stay clear of the head sphere)', { skip }, async () => {
  const rig = await make();
  const ex = createExercise(); ex.start();
  const centre = new rig.THREE.Vector3(), up = new rig.THREE.Vector3();
  let nearest = Infinity, where = '';
  const frames = Math.round((TOTAL * 1.02) / DT);
  for (let i = 0; i < frames; i++) {
    const s = ex.update(DT);
    rig.avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: DT, exercise: s.active ? { pose: s.pose } : null });
    if (i % 3) continue;
    rig.avatar.root.updateMatrixWorld(true);
    const headBone = rig.bone('head');
    up.set(0, 1, 0).transformDirection(headBone.matrixWorld);   // the head's own up
    centre.copy(rig.at('head')).addScaledVector(up, 9);          // middle of the skull, a little above the head joint
    for (const side of ['l', 'r']) {
      const palm = rig.at('palm' + side), d = palm.distanceTo(centre);
      if (d < nearest) { nearest = d; where = `${s.label || 'idle'} ${side}`; }
    }
  }
  // The skull is about 9 cm in radius: a palm 14 cm from its centre is still about 5 cm clear of the hair.
  assert.ok(nearest > 14, `closest palm to the skull centre: ${nearest.toFixed(1)} cm during ${where}`);
});

// ---- R7: bilingual names, the side list, tap-to-jump, and the contract the dogs read ----
test('R7: every move has a Chinese and an English name, and the HUD labels carry both', () => {
  assert.deepEqual(ROUTINE.map((m) => `${m.name} ${m.en}`), ['深蹲 Squat', '伏地挺身 Push-up', '開合跳 Jumping Jacks', '弓箭步 Lunge', '平板支撐 Plank', '伸展休息 Stretch & Rest']);
  const ex = createExercise({ routine: [ROUTINE[3]] }); ex.start();
  let label = ''; run(ex, 1.5, (s) => { label = s.label; });
  assert.equal(label, '弓箭步 Lunge 1/6（左）');
  const plank = createExercise({ routine: [ROUTINE[4]] }); plank.start();
  run(plank, 0.7 + 12.5, (s) => { label = s.label; });
  assert.equal(label, '平板支撐 Plank 12 s');
});

test('R7: goTo eases over 0.7 s into the chosen move, restarts its count at 1, then the loop continues in order', () => {
  const ex = createExercise(); ex.start();
  run(ex, 8);   // somewhere in the squats / push-ups
  assert.equal(ex.goTo('nope'), false);
  const before = ex.snapshot();
  assert.equal(ex.goTo('jacks'), true);
  const flat = (p) => [p.pf, p.pu, p.trunk * 50, ...p.feet.flatMap((f) => [f.s, f.f, f.u]), ...p.hands.flatMap((h) => [h.s, h.f, h.u])];
  let prev = flat(before), maxStep = 0, first = null, moves = [];
  run(ex, TRANSITION + 0.05, (s) => {
    first ??= s.label;
    const now = flat(s.pose); maxStep = Math.max(maxStep, ...now.map((v, i) => Math.abs(v - prev[i]))); prev = now;
  });
  assert.equal(first, '開合跳 Jumping Jacks 1/12', 'the count restarts at 1');
  assert.ok(maxStep < 3.5, `the jump eased in (largest frame step ${maxStep.toFixed(2)} cm)`);
  // follows the routine order from there: jacks, lunge, plank, rest, squat
  run(ex, TOTAL, (s) => { if (s.move && moves.at(-1) !== s.move) moves.push(s.move); });
  assert.deepEqual(moves.slice(0, 5), ['jacks', 'lunge', 'plank', 'rest', 'squat']);
  // tapping the current move restarts it
  ex.goTo('lunge'); run(ex, 3); const mid = ex.state.label; assert.match(mid, /弓箭步 Lunge \d\/6/);
  run(ex, 2.5); assert.notEqual(ex.state.label, '弓箭步 Lunge 1/6（左）');
  ex.goTo('lunge'); const again = ex.update(DT); assert.equal(again.label, '弓箭步 Lunge 1/6（左）');
  // idle: nothing to go to
  const idle = createExercise(); assert.equal(idle.goTo('squat'), false);
});

test('R7: the HUD workout list renders both names, highlights the running row, hides when idle and calls workoutGo on tap', async () => {
  // A very small DOM: enough for createHUD's panel code and its click handler.
  class Node {
    constructor() { this.children = []; this.dataset = {}; this.attrs = {}; this.hidden = false; this.className = ''; this.listeners = {}; this.parent = null; this.cells = {}; this.classList = { add() {}, remove() {}, contains: () => false }; this.style = {}; }
    append(...c) { for (const x of c) { x.parent = this; this.children.push(x); } }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); }
    setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return this.attrs[k] ?? null; }
    addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); } removeEventListener() {}
    closest(sel) { return sel === '[data-action]' && this.dataset.action ? this : null; }
    set innerHTML(html) {
      this._html = html;
      for (const m of html.matchAll(/<span class="(n|c)">([^<]*)(?:<small>([^<]*)<\/small>)?<\/span>/g)) this.cells[m[1]] = { textContent: m[1] === 'n' ? `${m[2]}|${m[3]}` : m[2] };
    }
    get innerHTML() { return this._html; }
    get isConnected() { return true; }
    querySelector(sel) {
      if (sel === '.c' || sel === '.n') return this.cells[sel.slice(1)];
      if (sel === '.wp-menu') return menu;
      if (sel === '.wp-current') return compactCount;
      if (sel === '.workout-panel') return panel;
      if (sel === '.status' || sel === '.target') return new Node();
      return button;
    }
    querySelectorAll(sel) { return sel === '.wp-row' ? this.children.filter((x) => x.className === 'wp-row') : []; }
  }
  const panel = new Node(), button = new Node(); button.cells.n = { textContent: '' }; button.querySelector = () => ({ textContent: '' });
  const menu = new Node(), compactCount = new Node();
  menu.dataset.action = 'workoutMenu';
  panel.className = 'workout-panel'; panel.hidden = true;
  const root = new Node(), host = new Node();
  const prior = { document: globalThis.document, window: globalThis.window, performance: globalThis.performance, matchMedia: globalThis.matchMedia };
  globalThis.document = { createElement: (tag) => (tag === 'div' ? root : Object.assign(new Node(), { tag })), documentElement: { classList: { add() {}, remove() {}, contains: () => false } }, getElementById: () => null };
  globalThis.window = { addEventListener() {}, removeEventListener() {} }; globalThis.matchMedia = () => ({ matches: false });
  try {
    const { createHUD } = await import('./fpv_hud.js?r7');
    const picked = [];
    root.querySelector = (sel) => (sel === '.workout-panel' ? panel : sel.startsWith('[data-action') ? button : sel === '.status' || sel === '.target' ? new Node() : button);
    const hud = createHUD({ host, getActions: () => ({ workoutGo: (id) => picked.push(id), coach: (id) => picked.push(id) }) });
    const ex = createExercise(); ex.start(); run(ex, 2);
    hud.setWorkout(ex.state, ex.routine);
    assert.equal(panel.hidden, false, 'shown while the workout runs');
    const rows = panel.querySelectorAll('.wp-row');
    assert.equal(rows.length, 6);
    assert.deepEqual(rows.map((r) => r.querySelector('.n').textContent), ROUTINE.map((m) => `${m.name}|${m.en}`), 'Chinese and English on every row');
    assert.deepEqual(rows.map((r) => r.getAttribute('aria-current')), ['true', 'false', 'false', 'false', 'false', 'false'], 'the running move is highlighted');
    assert.match(rows[0].querySelector('.c').textContent, /^1\/10$/);
    assert.equal(rows[1].querySelector('.c').textContent, '×8');
    assert.equal(rows[3].querySelector('.c').textContent, '×6 左右');
    assert.equal(rows[4].querySelector('.c').textContent, '15 s');
    // the live count and the highlight follow the routine
    ex.goTo('plank'); run(ex, 0.7 + 4.2); hud.setWorkout(ex.state, ex.routine);
    assert.deepEqual(rows.map((r) => r.getAttribute('aria-current')), ['false', 'false', 'false', 'false', 'true', 'false']);
    assert.equal(rows[4].querySelector('.c').textContent, '4/15 s');
    assert.equal(rows[0].querySelector('.c').textContent, '×10', 'the row that stopped running shows its plan again');
    // tapping a row asks for that move
    for (const fn of root.listeners.click) fn({ type: 'click', target: rows[2], detail: 1, stopPropagation() {}, preventDefault() {} });
    assert.deepEqual(picked, ['jacks']);
    // On a narrow device the program tabs and count remain, while the
    // separate settings sheet opens on touch and closes after a choice.
    assert.equal(menu.getAttribute('aria-expanded'), 'false');
    assert.match(compactCount.textContent, /平板支撐 4\/15 s/);
    const touch = target => {
      for (const fn of root.listeners.pointerup) fn({ type: 'pointerup', pointerType: 'touch', target,
        stopPropagation() {}, preventDefault() {} });
    };
    touch(menu);
    assert.equal(menu.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(picked, ['jacks']);
    touch(menu);
    assert.equal(menu.getAttribute('aria-expanded'), 'false');
    touch(menu);
    rows[2].classList.contains = token => token === 'wp-row';
    touch(rows[2]);
    assert.equal(menu.getAttribute('aria-expanded'), 'false');
    // A touch is followed by a synthetic click on some devices.
    for (const fn of root.listeners.click) fn({ type: 'click', target: rows[2], detail: 1, stopPropagation() {}, preventDefault() {} });
    assert.deepEqual(picked, ['jacks', 'jacks']);
    for (const fn of root.listeners.click) fn({ type: 'click', target: rows[2], detail: 0, stopPropagation() {}, preventDefault() {} });
    assert.deepEqual(picked, ['jacks', 'jacks', 'jacks']);
    // The small-screen menu must not keep covering the demonstration
    // after changing speed, repeating or resuming. No second action
    // from the iOS click that follows the pointer-up.
    const review = new Node();
    review.dataset.action = 'coach';
    for (const key of ['rate','repeat','pause']) {
      touch(menu);
      assert.equal(menu.getAttribute('aria-expanded'), 'true');
      review.dataset.move = key;
      touch(review);
      assert.equal(menu.getAttribute('aria-expanded'), 'false');
      for (const fn of root.listeners.click) fn({ type:'click',target:review,detail:1,stopPropagation() {},preventDefault() {} });
    }
    assert.deepEqual(picked.slice(3), ['rate','repeat','pause']);
    // Selecting a whole series uses a plain button, not a move row.
    // Its sheet should also close so it does not cover the avatar.
    const series = new Node();
    series.dataset.action = 'workoutGo';
    series.dataset.move = 'warmup-set';
    touch(menu);
    assert.equal(menu.getAttribute('aria-expanded'), 'true');
    touch(series);
    assert.equal(menu.getAttribute('aria-expanded'), 'false');
    assert.equal(picked.at(-1), 'warmup-set');
    // idle or easing out: hidden
    ex.stop(); run(ex, 0.3); hud.setWorkout(ex.state, ex.routine);
    assert.equal(panel.hidden, true, 'hidden while easing out');
    hud.setWorkout(null, ex.routine);
    assert.equal(panel.hidden, true);
  } finally { Object.assign(globalThis, prior); }
});

test('R7: fpv.workoutState is null when idle and {active, move, x, y, yaw, space} while working; index passes it to the dogs', () => {
  const fpv = readFileSync(new URL('./fpv.js', import.meta.url), 'utf8');
  const index = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(fpv, /get workoutState\(\)\{return active&&point&&lastWorkoutMove\?\{active:true,move:lastWorkoutMove,x:point\.x,y:point\.y,yaw,space:reachSpace\(exercise\.routine\)\}:null;\}/);
  assert.match(fpv, /hud\.setWorkout\(workout\.phase === 'on' \? exState : null, exercise\.routine\)/);
  assert.match(index, /workout:\(\)=>fpv\.workoutState/);
  assert.deepEqual(Object.keys(SPACE).sort(), ['ahead', 'behind', 'half']);
});
