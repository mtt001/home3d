import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as Motion from '../docs/motion_polish.js';

const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
const specifier = process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE;
let THREE = null;
if (specifier) THREE = await import(specifier.startsWith('/') ? `file://${specifier}` : specifier);
const skip = !THREE && 'Set HOME3D_THREE_MODULE to a local Three.js ES module';
const { makeDogRig } = await import('../docs/dog_rig.js');
const dogs = model.furniture.filter(item => item.category === 'dog');
const DT = 1 / 60;
const STRIDE = 35;   // cm of travel per gait cycle (dog_rig STRIDE_CM)

test('springs: critically damped never overshoots, under-damped does, large steps stay stable', () => {
  const crit = Motion.makeSpring(), under = Motion.makeSpring();
  let peakCrit = 0, peakUnder = 0;
  for (let i = 0; i < 300; i++) { peakCrit = Math.max(peakCrit, Motion.stepSpring(crit, 1, DT, 8, 1)); peakUnder = Math.max(peakUnder, Motion.stepSpring(under, 1, DT, 20, 0.4)); }
  assert.ok(peakCrit <= 1.0005, `critical ${peakCrit}`);
  assert.ok(peakUnder > 1.05, `under-damped overshoots ${peakUnder}`);
  const big = Motion.makeSpring();
  for (let i = 0; i < 20; i++) Motion.stepSpring(big, 1, 0.5, 60, 0.5);
  assert.ok(Number.isFinite(big.x) && Math.abs(big.x - 1) < 0.05, 'stable at dt=0.5');
});

test('look-at is bounded in yaw and pitch for any target', () => {
  for (const [f, l, dy] of [[100, 0, 0], [-100, 0, 0], [0, 300, 900], [1, -1, -900], [0, 0, 5]]) {
    const a = Motion.lookAngles(f, l, dy, 0.75, 0.35);
    assert.ok(Math.abs(a.yaw) <= 0.75 + 1e-9 && Math.abs(a.pitch) <= 0.35 + 1e-9, JSON.stringify(a));
  }
});

test('gaze: the head leads the neck, the torso only joins for big turns, all bounded', () => {
  const g = Motion.makeGaze();
  for (let i = 0; i < 6; i++) Motion.stepGaze(g, 0.3, 0, DT);
  assert.ok(g.head.x > g.neck.x * 1.2, 'head moves ahead of neck');
  assert.ok(Math.abs(g.torso.x) < 0.01, 'small glance leaves the torso alone');
  for (let i = 0; i < 240; i++) Motion.stepGaze(g, 0.75, 0.3, DT);
  assert.ok(g.torso.x > 0.02 && g.torso.x < 0.2, `torso share ${g.torso.x}`);
  assert.ok(g.head.x + g.neck.x < 0.8, 'total stays within the requested yaw');
});

test('dog trot: diagonal legs in phase, spine flexes laterally, head stays steadier than the torso', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  const hip = n => rig.root.getObjectByName(n);
  const body = rig.root.getObjectByName('body'), head = rig.root.getObjectByName('head');
  let phase = 0, diag = 0, n = 0, spine = 0, bodyRoll = 0, headRoll = 0;
  for (let i = 0; i < 300; i++) {
    phase += 56 * DT / STRIDE * Math.PI * 2;
    rig.update(DT, { state: 'walk', speed: 56, phase });
    if (i < 120) continue;
    diag += Math.abs(hip('front-near-hip').rotation.z - hip('rear-far-hip').rotation.z) + Math.abs(hip('front-far-hip').rotation.z - hip('rear-near-hip').rotation.z);
    spine = Math.max(spine, Math.abs(body.rotation.y));
    bodyRoll = Math.max(bodyRoll, Math.abs(body.rotation.x)); headRoll = Math.max(headRoll, Math.abs(head.rotation.x + body.rotation.x));
    n++;
  }
  assert.ok(diag / n < 0.3, `diagonal error ${(diag / n).toFixed(3)}`);
  assert.ok(spine > 0.03 && spine < 0.12, `spine flex ${spine.toFixed(3)} rad`);
  assert.ok(headRoll < bodyRoll * 0.6, `head world roll ${headRoll.toFixed(3)} vs body ${bodyRoll.toFixed(3)}`);
});

test('dog foot slide: a planted paw stays put during stance (under 1 cm drift), at walk and trot speed', { skip }, () => {
  for (const speed of [30, 56]) for (const dog of dogs) {
    const rig = makeDogRig(THREE, dog);
    const w = Number(dog.w) || 24, h = Number(dog.h) || 42;
    const hips = ['front-near-hip', 'front-far-hip', 'rear-near-hip', 'rear-far-hip'].map(nm => rig.root.getObjectByName(nm));
    let phase = 0, x = 0;
    const run = [null, null, null, null];
    let worst = 0, stances = 0;
    for (let i = 0; i < 420; i++) {
      phase += speed * DT / STRIDE * Math.PI * 2; x += speed * DT;
      rig.update(DT, { state: 'walk', speed, phase, x, y: 0, heading: 0 });
      rig.root.updateMatrixWorld(true);
      hips.forEach((hp, k) => {
        if (!rig.root.userData.pawContacts[k]) { run[k] = null; return; }
        const p = new THREE.Vector3(w * (k < 2 ? .045 : -.023), -h * .401, 0).applyMatrix4(hp.matrixWorld);
        if (!run[k]) { run[k] = p; stances++; return; }
        if (i > 120) worst = Math.max(worst, Math.hypot(p.x - run[k].x, p.z - run[k].z));
      });
    }
    assert.ok(stances > 8, `${dog.name}: stances observed ${stances}`);
    assert.ok(worst < 1.0, `${dog.name} @${speed}: paw drift ${worst.toFixed(2)} cm`);
  }
});

test('dog foot slide, turning: pivoting on the spot and cornering re-plant the paws instead of dragging them', { skip }, () => {
  for (const dog of dogs) {
    const rig = makeDogRig(THREE, dog);
    const w = Number(dog.w) || 24, h = Number(dog.h) || 42;
    const hips = ['front-near-hip', 'front-far-hip', 'rear-near-hip', 'rear-far-hip'].map(nm => rig.root.getObjectByName(nm));
    let phase = 0, x = 0, y = 0, heading = 0, dragged = 0, drift = 0, lifts = 0;
    const last = [], held = [];
    for (let i = 0; i < 480; i++) {
      // Walk, corner while walking, stop, turn right round on the spot (as the brain does before a reversal), stand.
      const speed = i < 200 ? 56 : 0;
      if (i >= 120 && i < 150) heading += Math.PI / 2 / 30;
      if (i >= 240 && i < 280) heading += 4.8 * DT;
      phase += speed * DT / STRIDE * Math.PI * 2; x += speed * DT * Math.cos(heading); y += speed * DT * Math.sin(heading);
      rig.update(DT, { state: i < 200 || (i >= 240 && i < 280) ? 'chase' : 'stand', speed, phase, x, y, heading });
      rig.root.updateMatrixWorld(true);
      hips.forEach((hp, k) => {
        const p = new THREE.Vector3(w * (k < 2 ? .045 : -.023), -h * .401, 0).applyMatrix4(hp.matrixWorld);
        const planted = rig.root.userData.pawContacts[k];
        if (i > 240 && i < 340) {
          if (last[k] && p.y < .8 && last[k].y < .8) dragged = Math.max(dragged, Math.hypot(p.x - last[k].x, p.z - last[k].z));
          if (p.y > 1.2 && last[k] && last[k].y <= 1.2) lifts++;
        }
        last[k] = p;
        if (!planted) { held[k] = null; return; }
        held[k] ??= p;
        if (i > 120) drift = Math.max(drift, Math.hypot(p.x - held[k].x, p.z - held[k].z));
      });
    }
    assert.ok(lifts >= 4, `${dog.name}: paws picked up while turning ${lifts}`);
    assert.ok(dragged < 1.0, `${dog.name}: a paw on the floor moved ${dragged.toFixed(2)} cm in one frame`);
    assert.ok(drift < 1.5, `${dog.name}: planted paw drift ${drift.toFixed(2)} cm`);
  }
});

test('dog transitions are blended: stand to down is smooth, starts from rest and does not overshoot', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  const body = rig.root.getObjectByName('body');
  for (let i = 0; i < 60; i++) rig.update(DT, { state: 'stand' });
  const ys = [];
  for (let i = 0; i < 150; i++) { rig.update(DT, { state: 'down' }); ys.push(body.position.y); }
  const v = ys.map((y, i) => i ? y - ys[i - 1] : 0);
  const peak = Math.max(...v.map(Math.abs));
  assert.ok(ys.at(-1) < ys[0] - 4, 'the dog actually lowers');
  assert.ok(Math.abs(v[1]) < peak * 0.7 && Math.abs(v[2]) > Math.abs(v[1]) && Math.abs(v[3]) > Math.abs(v[2]), `eases in (steps ${v.slice(1, 5).map(x => x.toFixed(3))} vs peak ${peak.toFixed(3)})`);
  let maxJerk = 0; for (let i = 2; i < v.length; i++) maxJerk = Math.max(maxJerk, Math.abs(v[i] - v[i - 1]));
  assert.ok(maxJerk < peak * 0.25, `no velocity pops (${maxJerk.toFixed(3)} vs ${peak.toFixed(3)})`);
  const lowest = Math.min(...ys);
  assert.ok(ys.at(-1) - lowest < 0.5, 'settles without bouncing back');
  // and back up again, also without a snap
  const up = [];
  for (let i = 0; i < 150; i++) { rig.update(DT, { state: 'stand' }); up.push(body.position.y); }
  assert.ok(Math.max(...up.map((y, i) => i ? Math.abs(y - up[i - 1]) : 0)) < 1.2, 'standing up has no snap');
});

test('dog look-at: yaw and pitch stay bounded, the dog looks up at a close standing owner and not when far', { skip }, () => {
  const run = target => { const rig = makeDogRig(THREE, dogs[1] || dogs[0]); const head = rig.root.getObjectByName('head'); for (let i = 0; i < 58; i++) rig.update(DT, { state: 'stand', x: 0, y: 0, heading: 0, standImmediate: true, viewTarget: target }); return { yaw: head.rotation.y, pitch: head.rotation.z }; };
  const base = run({ x: 100, z: 0 });
  const close = run({ x: 80, z: 40, y: 150 });
  const far = run({ x: 900, z: 0, y: 150 });
  assert.ok(Math.abs(close.yaw) <= 0.72 + 0.5, `yaw bounded ${close.yaw}`);
  assert.ok(close.pitch - base.pitch > 0.1 && close.pitch - base.pitch < 0.5, `looks up ${(close.pitch - base.pitch).toFixed(2)}`);
  assert.ok(Math.abs(far.pitch - base.pitch) < 0.08, 'no pitch toward a distant camera');
});

test('dog tail follows with a lag and stays bounded; ears stay finite; yawn happens and ends', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[1] || dogs[0]);
  const tail = rig.root.getObjectByName('tail');
  let maxTail = 0, yawned = false, ended = false;
  const head = rig.root.getObjectByName('head');
  const lifts = [];
  for (let i = 0; i < 60 * 80; i++) {
    rig.update(DT, { state: 'stand', excitement: 0.8 });
    maxTail = Math.max(maxTail, Math.abs(tail.rotation.y));
    assert.ok(Number.isFinite(tail.rotation.y) && Number.isFinite(tail.rotation.z));
    if (i > 60 * 15) lifts.push(head.rotation.z);   // she has sat down by then
  }
  // A yawn lifts the nose over the pose she sits in, not to the ceiling.
  const settled = lifts.toSorted((a, b) => a - b)[lifts.length >> 1];
  for (const z of lifts) {
    const lift = z - settled;
    assert.ok(lift < 0.6, `nose to the ceiling ${lift.toFixed(2)}`);
    if (lift > 0.3) yawned = true;
    if (yawned && lift < 0.15) ended = true;
  }
  assert.ok(maxTail > 0.2 && maxTail < 1.0, `tail wag amplitude ${maxTail.toFixed(2)}`);
  assert.ok(yawned && ended, 'a calm dog yawns within 80 s and relaxes again');
});

test('acceleration lean: the body pitches while speeding up and braking, then settles', { skip }, () => {
  const rig = makeDogRig(THREE, dogs[0]);
  const body = rig.root.getObjectByName('body');
  for (let i = 0; i < 60; i++) rig.update(DT, { state: 'stand' });
  const rest = body.rotation.z;
  let lo = 0, hi = 0, phase = 0;
  for (let i = 0; i < 90; i++) { phase += (i * DT * 56 / 1.5) * DT / STRIDE * Math.PI * 2; rig.update(DT, { state: 'walk', speed: Math.min(56, i * 2.5), phase }); lo = Math.min(lo, body.rotation.z - rest); }
  for (let i = 0; i < 60; i++) { rig.update(DT, { state: 'stand', speed: 0 }); hi = Math.max(hi, body.rotation.z - rest); }
  for (let i = 0; i < 180; i++) rig.update(DT, { state: 'stand', speed: 0 });
  assert.ok(lo < -0.01 && lo > -0.2, `nose dips on push-off ${lo.toFixed(3)}`);
  assert.ok(Math.abs(body.rotation.z - rest) < 0.02, 'settles back');
  assert.ok(hi > lo, 'braking pitches the other way');
});
