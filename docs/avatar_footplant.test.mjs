// R3: foot plant and turn-in-place, measured on the real avatar through the real createAvatar pipeline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';

let rig = null;
async function load() {
  if (rig) return rig;
  const base = pathToFileURL(modulePath.replace(/build\/three\.module\.js$/, '')).href;
  // createAvatar loads the GLB with GLTFLoader through the page's import map; map the same names to the local three.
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
  const scene = new THREE.Scene();
  const avatar = createAvatar({ THREE, scene, onError: (e) => { throw e; } });
  await avatar.load();
  const bone = (name) => { let found; avatar.root.traverse((n) => { if (n.isBone && n.name.toLowerCase() === name) found = n; }); return found; };
  rig = { THREE, avatar, feet: [bone('footl'), bone('footr')], bone };
  return rig;
}

// Walk straight at `speed` cm/s and report, per foot, how far the ankle moves in the world while it is on the floor.
async function walkDrift(speed, seconds = 6) {
  const { THREE, avatar, feet } = await load();
  const dt = 1 / 60, v = new THREE.Vector3();
  let distance = 0;
  const samples = [];
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    distance += Math.min(speed, speed * i / 60) * dt;
    avatar.update({ x: 0, z: -distance, yaw: 0, walking: true, walkDistance: distance, visible: true, dt, holdLeash: true });
    avatar.root.updateMatrixWorld(true);
    if (i >= 120) samples.push(feet.map((f) => f.getWorldPosition(v.clone())));
  }
  const result = [];
  for (let k = 0; k < 2; k++) {
    const low = Math.min(...samples.map((s) => s[k].y));
    let run = [], drifts = [];
    const flush = () => { if (run.length > 6) drifts.push(Math.hypot(run.at(-1).x - run[0].x, run.at(-1).z - run[0].z)); run = []; };
    for (const s of samples) { if (s[k].y < low + 0.3) run.push(s[k]); else flush(); }
    flush();
    result.push({ drifts, low, high: Math.max(...samples.map((s) => s[k].y)) });
  }
  return result;
}

test('walking: a foot on the floor stays put in the world (no skating) at slow, normal and fast speed', { skip }, async () => {
  for (const speed of [70, 135, 180]) {
    for (const foot of await walkDrift(speed)) {
      assert.ok(foot.drifts.length >= 3, `several stance phases at ${speed} cm/s`);
      assert.ok(Math.max(...foot.drifts) < 2, `stance drift ${foot.drifts.map((d) => d.toFixed(2))} cm at ${speed} cm/s (was about 30 cm)`);
    }
  }
});

// R5: a rolling heel (toes stay down, the foot pitches) lifts the trailing ankle a few cm at push-off, so the highest ankle is about 14 cm.
test('walking: ankles do not sink below the floor or float: the planted ankle is at 4.72 cm and the trailing heel rises to at most ~21 cm', { skip }, async () => {
  for (const foot of await walkDrift(135)) {
    assert.ok(Math.abs(foot.low - 4.72) < 0.05, `planted ankle at ${foot.low}`);
    assert.ok(foot.high > 9 && foot.high < 21, `swing apex ${foot.high}`);
  }
});

test('standing still turns on the spot by stepping: planted feet do not rotate or slide, and a 180 degree turn takes a few steps', { skip }, async () => {
  const { THREE, avatar, feet } = await load();
  const dt = 1 / 60, v = new THREE.Vector3();
  const place = (f) => f.getWorldPosition(v.clone());
  for (let i = 0; i < 120; i++) avatar.update({ x: 0, z: 0, yaw: 0, walking: false, visible: true, dt });
  avatar.root.updateMatrixWorld(true);
  const start = feet.map(place);
  // Idle: both ankles stay where they are for 5 s of breathing and weight shift.
  for (let i = 0; i < 300; i++) avatar.update({ x: 0, z: 0, yaw: 0, walking: false, visible: true, dt: 1 / 60 });
  avatar.root.updateMatrixWorld(true);
  feet.forEach((f, k) => assert.ok(place(f).distanceTo(start[k]) < 0.6, `idle foot ${k} moved ${place(f).distanceTo(start[k])}`));
  // Turn 180 degrees over one second.
  let steps = 0, prev = feet.map(place);
  let planted = [true, true];
  for (let i = 0; i < 120; i++) {
    avatar.update({ x: 0, z: 0, yaw: Math.PI * Math.min(1, i / 60), walking: false, visible: true, dt });
    avatar.root.updateMatrixWorld(true);
    const now = feet.map(place);
    now.forEach((p, k) => {
      const moving = p.distanceTo(prev[k]) > 0.4 || p.y > 4.72 + 0.5;
      if (moving && planted[k]) steps++;
      planted[k] = !moving;
    });
    prev = now;
  }
  assert.ok(steps >= 2 && steps <= 8, `turned with ${steps} foot steps`);
  // Settled again, the feet are under the new facing: each ankle is about its rest distance from the other, side by side.
  for (let i = 0; i < 90; i++) avatar.update({ x: 0, z: 0, yaw: Math.PI, walking: false, visible: true, dt });
  avatar.root.updateMatrixWorld(true);
  const [a, b] = feet.map(place);
  // (a foot may rest up to the 9 cm step threshold away from its column, so allow that on both sides)
  assert.ok(a.distanceTo(b) > 14 && a.distanceTo(b) < 33, `feet ${a.distanceTo(b)} cm apart after the turn`);
});

// Owner 12/22: the knee straightened again in mid swing (42 -> 25 -> 62 degrees) and the shin looked stiff.
test('walking: the swing knee folds once and then opens, without the old dip in the middle', { skip }, async () => {
  const { THREE, avatar, bone } = await load();
  const dt = 1 / 120, at = name => bone(name).getWorldPosition(new THREE.Vector3());
  for (const speed of [100, 135]) {
    let distance = 0, up = 0, dip = 0, peak = 0;
    avatar.hide();
    for (let i = 0; i < 120 * 6; i++) {
      distance += Math.min(speed, speed * i / 120) * dt;
      avatar.update({ x: 0, z: -distance, yaw: 0, walking: true, walkDistance: distance, visible: true, dt });
      avatar.root.updateMatrixWorld(true);
      if (i < 360) continue;
      const hip = at('upperlegl'), knee = at('lowerlegl'), ankle = at('footl');
      const bend = 180 - hip.sub(knee).angleTo(ankle.sub(knee)) * 180 / Math.PI;
      // Follow each rise from a nearly straight leg to its peak; `dip` is how far it falls back on the way.
      if (bend < 20) up = 0;
      else { up = Math.max(up, bend); if (up < 58) dip = Math.max(dip, up - bend); }
      peak = Math.max(peak, bend);
    }
    assert.ok(peak > 55 && peak < 70, `peak knee bend ${peak.toFixed(0)} at ${speed} cm/s`);
    assert.ok(dip < 8, `the knee opened ${dip.toFixed(0)} degrees mid swing at ${speed} cm/s (was 17)`);
  }
});

// Down a flight of 17.5 x 24 cm treads: stepped heights under the feet, as the journey gives them.
test('stairs: a foot never jumps, and a foot that is down stays on its tread', { skip }, async () => {
  const { THREE, avatar, feet } = await load();
  const dt = 1 / 30, v = new THREE.Vector3(), run = 24, rise = 17.5, slope = rise / run;
  let along = 0, prev = null, worst = 0, down = 0, off = 0;
  for (let i = 0; i < 240; i++) {
    along += 135 * dt * run / Math.hypot(run, rise);
    const y = -along * slope, z = -along;
    const stairAt = Object.assign((x, pz) => -Math.floor(-pz / run) * rise - y, { y });
    avatar.update({ x: 0, z, yaw: 0, walking: true, walkDistance: along * Math.hypot(run, rise) / run, visible: true, dt, stairAt });
    avatar.root.position.y = y;
    avatar.root.updateMatrixWorld(true);
    const now = feet.map((f) => f.getWorldPosition(v.clone()));
    if (prev && i > 60) now.forEach((p, k) => {
      worst = Math.max(worst, p.distanceTo(prev[k]));
      if (p.distanceTo(prev[k]) < 1) { down++; const above = (((p.y - 4.72) % rise) + rise) % rise; if (Math.min(above, rise - above) > 1.5) off++; }
    });
    prev = now;
  }
  avatar.root.position.y = 0;
  assert.ok(worst <= 20, `largest foot step ${worst.toFixed(1)} cm in one frame`);
  assert.ok(down > 20, `frames with a resting foot: ${down}`);
  assert.ok(off / down < 0.1, `resting foot off the tread in ${off} of ${down} frames`);
});
