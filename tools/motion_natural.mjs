// Fixed-step, flat-ground companion to the 4C replay. Camera follows the
// root only. All metrics use unprojected rig transforms, never preview pixels.
import { load } from './motion_fixture.mjs';
import { walkingCycle } from '../docs/fpv_stride.js';
import { makeDogRig, dogStride } from '../docs/dog_rig.js';
import { readFileSync } from 'node:fs';
const dogs = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url))).furniture.filter(
  (f) => f.category === 'dog',
);
const dt = 1 / 60,
  tau = Math.PI * 2;
const mean = (a) => a.reduce((sum, x) => sum + x, 0) / a.length;
const round = (x) => +x.toFixed(3);
function harmonic(values, cycles) {
  let sin = 0,
    cos = 0;
  values.forEach((x, i) => {
    const a = (tau * i * cycles) / values.length;
    sin += x * Math.sin(a);
    cos += x * Math.cos(a);
  });
  return { phase: Math.atan2(sin, cos), magnitude: (2 * Math.hypot(sin, cos)) / values.length };
}
// Central span of 200 ms rejects frame-scale quantization. Third finite
// difference of pelvis height at 15 Hz, converted from cm to m/s³.
function jerk(y) {
  const samples = y
    .slice(12)
    .map((v, i) => (Math.abs(v - 3 * y[i + 8] + 3 * y[i + 4] - y[i]) * 15 ** 3) / 100);
  return Math.max(...samples);
}
export async function naturalness(render) {
  const { THREE, avatar, bone, feet } = await load();
  const pos = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
  const pelvis = ['upperlegl', 'upperlegr'].map(bone),
    shoulders = ['upperarml', 'upperarmr'].map(bone);
  const yaw = (pair) => {
    const d = pos(pair[1]).sub(pos(pair[0]));
    return Math.atan2(d.z, d.x);
  };
  const rows = [];
  let distance = 0;
  // Same physical test speeds as before. Sample five complete cycles
  // at the new cadence, independently of the contacts being measured.
  for (const baseline of [60, 36]) {
    const speed = (92 * 60) / baseline,
      period = 60 * walkingCycle(speed) / speed,
      hips = [],
      chest = [],
      height = [],
      touch = [[], []],
      down = [false, false];
    for (let i = -120; i < period * 5; i++) {
      distance += speed * dt;
      avatar.update({ x: 0, z: -distance, yaw: 0, walking: true, walkDistance: distance, visible: true, dt });
      avatar.root.updateMatrixWorld(true);
      if (i < 0) continue;
      hips.push(yaw(pelvis));
      chest.push(yaw(shoulders));
      height.push(mean(pelvis.map((b) => pos(b).y)));
      feet.forEach((foot, j) => {
        const contact = pos(foot).y < 5.02;
        if (contact && !down[j] && i) touch[j].push(i);
        down[j] = contact;
      });
      if (i < baseline * 2) render?.('owner' + baseline, avatar.root, i);
    }
    const a = harmonic(hips, 5),
      b = harmonic(chest, 5);
    const phase = (180 / Math.PI) * Math.acos(Math.cos(a.phase - b.phase));
    const strikes = touch.flat().sort((a, b) => a - b);
    const timing = Math.max(...strikes.slice(1).map((x, i) => Math.abs(x - strikes[i] - period / 2)));
    const peak = jerk(height);
    rows.push({
      name: 'owner' + baseline,
      speed: round(speed),
      phase: round(phase),
      hipDeg: round((a.magnitude * 180) / Math.PI),
      shoulderDeg: round((b.magnitude * 180) / Math.PI),
      jerk: round(peak),
      strikes: strikes.length,
      timingFrames: timing,
      pass:
        phase > 120 &&
        a.magnitude > 0.01 &&
        b.magnitude > 0.01 &&
        peak < 200 &&
        strikes.length >= 9 &&
        timing <= 2,
    });
  }
  for (const item of dogs)
    for (const period of [36, 16]) {
      const rig = makeDogRig(THREE, item),
        speed = (35 * 60) / period,
        // Frames per leg cycle at this speed: the dog's stride grows with its pace.
        cycle = (dogStride(speed, item.id === '狗-2') * 60) / speed;
      const gallop = period === 16,
        counts = [0, 0, 0, 0],
        first = [-1, -1, -1, -1];
      let last = [],
        air = 0;
      for (let i = -120; i < Math.round(cycle * 5); i++) {
        rig.update(dt, {
          x: i * speed * dt,
          y: 0,
          heading: 0,
          state: gallop ? 'chase' : 'walk',
          speed,
          phase: (tau * i) / period,
        });
        rig.root.updateMatrixWorld(true);
        const contacts = rig.root.userData.pawContacts;
        if (i >= 0) {
          if (!contacts.some(Boolean)) air++;
          contacts.forEach((on, j) => {
            if (on && !last[j]) {
              counts[j]++;
              if (first[j] < 0) first[j] = i;
            }
          });
          if (i < cycle * 3) render?.(item.id + '-' + period, rig.root, i);
        }
        last = contacts.slice();
      }
      const gap = (i, j) => {
        const d = Math.abs(first[i] - first[j]) % cycle;
        return Math.min(d, cycle - d);
      };
      const pair = gallop ? Math.max(gap(0, 1), gap(2, 3)) : Math.max(gap(0, 3), gap(1, 2));
      rows.push({
        name: item.id + '-' + period,
        gait: rig.root.userData.gait,
        speed: round(speed),
        touch: first.join('/'),
        pairFrames: pair,
        airFrames: air,
        pass:
          counts.every((n) => Math.abs(n - 5) <= 1) &&
          (gallop ? air > 0 && pair <= 4 && gap(0, 2) >= 6 : air === 0 && pair <= 3 && gap(0, 1) >= cycle * 0.4),
      });
    }
  return rows;
}
