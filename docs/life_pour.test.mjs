import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { wateringHands } from './life_pour.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const balcony = station('balcony', model.furniture, nav, nav.spawn());

test('watering crosses between planters with a level can and loops without a hand jump', () => {
  const first = wateringHands(0);
  assert.deepEqual(first, wateringHands(14));
  for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(first[i][0] - wateringHands(13.999)[i][0]) < 0.01);
  }
  assert.ok(wateringHands(4)[1][0] < 0);
  assert.ok(wateringHands(9)[1][0] > 20);
  assert.equal(wateringHands(7)[1][2], 108);
});

// Sample the actual rendered rings, including both endpoints, after all IK
// and world transforms. The cylinder has a duplicate seam vertex per ring.
function ring(T, stream, j) {
  const p = stream.geometry.attributes.position;
  const n = stream.geometry.parameters.radialSegments;
  const center = new T.Vector3();
  for (let i = 0; i < n; i++) center.add(new T.Vector3().fromBufferAttribute(p, j * (n + 1) + i));
  return stream.localToWorld(center.divideScalar(n));
}

test('real 4C balcony sends two separate jets from the rose into the correct soil', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const root = avatar.root;
  const pos = { x: balcony.end.x, z: balcony.end.y, yaw: balcony.yaw, visible: true, dt: 1 / 60 };
  const pose = { ...balcony, choreography: true, weight: 1 };
  const mesh = root.getObjectByName('outfit-baked');
  const pads = mesh.userData.parts.filter((p) =>
    /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/.test(p.name),
  );
  const v = new T.Vector3();
  let peak = 0,
    prev,
    source = 0,
    landing = 0,
    clearance = Infinity,
    flow = false;
  const starts = [],
    hits = [0, 0];
  for (let i = 0; i <= 870; i++) {
    const t = (pose.t = i / 60);
    avatar.update({ ...pos, life: pose });
    const stream = root.getObjectByName('life-pour');
    const right = root.getObjectByName('life-R');
    const rose = root.getObjectByName('life-rose').getWorldPosition(new T.Vector3());
    const splash = root.getObjectByName('life-splash');
    const wet = root.getObjectsByProperty('name', 'life-wet-soil');
    assert.equal(wet.length, 2);
    if (prev) peak = Math.max(peak, prev.distanceTo(rose));
    prev = rose;
    if (t >= 1)
      assert.ok(right.getWorldPosition(v).distanceTo(bone('palmr').getWorldPosition(new T.Vector3())) < 0.05);
    if (t > 6 && t < 7.95) assert.ok(!stream.visible && !splash.visible);
    if (stream.visible && !flow) starts.push(t);
    flow = stream.visible;
    if (!flow) {
      assert.ok(!splash.visible);
      continue;
    }
    const side = t < 7 ? 0 : 1;
    const age = t - (side ? 8.58 : 3.18);
    const top = ring(T, stream, 0);
    const bottom = ring(T, stream, stream.geometry.parameters.heightSegments);
    if (age <= 1.96) {
      source = Math.max(source, top.distanceTo(rose));
      // Check the mesh itself. A centred reference point alone cannot
      // catch an angled nozzle cutting through a horizontal water ring.
      const lip = root.getObjectByName('life-spout-lip');
      const profile = lip.geometry.parameters.points;
      const end = Math.min(...profile.map((p) => p.y));
      const bore = Math.min(...profile.filter((p) => p.y === end).map((p) => p.x));
      const vertices = stream.geometry.attributes.position;
      for (let j = 0; j < stream.geometry.parameters.radialSegments; j++) {
        lip.worldToLocal(stream.localToWorld(v.fromBufferAttribute(vertices, j)));
        assert.ok(Math.abs(v.y - end) < 0.001, 'water ring detached from outlet plane');
        assert.ok(Math.hypot(v.x, v.z) < bore, 'water passes through the metal lip');
      }
      const body = root.getObjectByName('life-watering-can').getWorldPosition(v);
      assert.ok(rose.y < body.y - 5, 'tip is not visible below the can');
    }
    assert.ok(top.y > bottom.y);
    if (splash.visible) {
      const target = wet[side].getWorldPosition(v);
      target.y += 0.15;
      landing = Math.max(landing, bottom.distanceTo(target));
      assert.ok(wet[side].visible);
      hits[side]++;
    }
    if (i % 6 === 0) {
      for (const pad of pads) {
        for (let j = 0; j < pad.vertexCount; j++) {
          // Measure from the can body itself, wherever the grip puts it.
          root.getObjectByName('life-watering-can').worldToLocal(mesh.localToWorld(mesh.getVertexPosition(pad.vertexStart + j, v)));
          const radius = 7.85 - 0.02 * v.y;
          clearance = Math.min(
            clearance,
            Math.max(Math.hypot(v.x, v.z) - radius, Math.abs(v.y) - 7.5),
          );
        }
      }
    }
  }

  assert.equal(starts.length, 2);
  assert.ok(hits.every((n) => n > 100));
  assert.ok(peak < 1.5, 'rose displacement cm/frame ' + peak);
  assert.ok(pads.length > 10);
  assert.ok(source < 0.05 && landing < 0.05);
  assert.ok(clearance > -0.01 && clearance < 0.5);
  avatar.update({ ...pos, life: { ...pose, t: 4, weight: 0.7 } });
  assert.ok(!root.getObjectByName('life-pour').visible);
  avatar.update({ ...pos, life: null });
  assert.ok(!root.getObjectByName('life-R').parent.visible);
});

test('lifePour=off retains the previous balcony routine', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifePour=off' };
    const classic = await import('./life_pour.js?classic');
    assert.equal(classic.watering, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});

test('4C balcony: watch the receiving pot and keep beads on the wetted leaves', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const pose = { ...balcony, choreography: true, weight: 1 };
  const m = new T.Matrix4(),
    p = new T.Vector3(),
    v = new T.Vector3(),
    eye = new T.Vector3(),
    ray = new T.Vector3(),
    prev = new T.Vector3();
  const hits = [0, 0],
    surface = new T.Vector3(),
    gradient = new T.Vector3();
  let error = 0,
    step = 0,
    drift = 0;
  for (let i = 0; i <= 840; i++) {
    const t = (pose.t = i / 60);
    avatar.update({
      visible: true,
      dt: 1 / 60,
      x: balcony.end.x,
      z: balcony.end.y,
      yaw: balcony.yaw,
      life: pose,
    });
    const drops = avatar.root.getObjectByName('life-leaf-drops');
    const base = drops.parent;
    const leaves = base.getObjectsByProperty('name', 'life-planter-leaf');
    const soil = base.getObjectsByProperty('name', 'life-wet-soil');
    const head = bone('head');
    head.localToWorld(eye.set(0, 0.175, 0.256));
    ray.set(0, -Math.sin(0.37), Math.cos(0.37)).transformDirection(head.matrixWorld);
    if (i > 60) step = Math.max(step, (prev.angleTo(ray) * 180) / Math.PI);
    prev.copy(ray);
    if (base.getObjectByName('life-splash').visible) {
      const goal = soil[t < 7 ? 0 : 1].getWorldPosition(v);
      error = Math.max(error, (ray.angleTo(goal.sub(eye)) * 180) / Math.PI);
    }
    if (t < 3.38 || t === 14) assert.ok(!drops.visible);
    if (!drops.visible) continue;
    for (let j = 0; j < drops.count; j++) {
      drops.getMatrixAt(j, m);
      p.setFromMatrixPosition(m);
      const side = p.x < 0 ? 0 : 1;
      assert.ok(soil[side].visible);
      let min = Infinity;
      for (const leaf of leaves.slice(side * 6, side * 6 + 6)) {
        v.copy(p).sub(leaf.position).applyQuaternion(leaf.quaternion.clone().invert());
        // Project the bead centre onto the leaf's implicit ellipsoid,
        // independently of the placement angles used by the animation.
        surface.copy(v);
        for (let n = 0; n < 6; n++) {
          gradient.copy(surface).divide(leaf.scale).divide(leaf.scale);
          const residual = surface.dot(gradient) - 1;
          surface.addScaledVector(gradient, -residual / (2 * gradient.lengthSq()));
        }
        min = Math.min(min, surface.distanceTo(v) - m.elements[0]);
      }
      drift = Math.max(drift, min);
      hits[side]++;
    }
  }
  console.log({ error, step, drift, hits });
  assert.ok(error < 2 && step < 2);
  assert.ok(hits.every((n) => n > 1000) && drift < 1e-5);
});

test('4C balcony: hold the side grip throughout both pours and the transfer', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 60, x: balcony.end.x, z: balcony.end.y, yaw: balcony.yaw };
  const life = { ...balcony, choreography: true, weight: 1 };
  avatar.update(opts);
  const skin = avatar.root.getObjectByName('outfit-baked'),
    wrist = bone('palmr'),
    thumb = bone('thumb1r');
  const saved = thumb.position.clone(),
    v = new T.Vector3(),
    prev = new T.Quaternion(),
    matrix = new T.Matrix4();
  const tips = ['thumb-r', ...[0, 1, 2, 3].map((i) => 'finger-r-' + i + '-c')];
  const pads = skin.userData.parts
    .filter((p) => /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-r/.test(p.name))
    .map((part) => ({ part, index: tips.indexOf(part.name.slice(7)) }));
  assert.equal(pads.filter((p) => p.index >= 0).length, 5);
  const gaps = tips.map(() => 0);
  let min = Infinity,
    railGap = Infinity,
    step = 0;
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    const bar = avatar.root.getObjectByName('life-can-handle');
    if (i) step = Math.max(step, (prev.angleTo(wrist.quaternion) * 180) / Math.PI);
    prev.copy(wrist.quaternion);
    matrix.copy(bar.matrixWorld).invert().multiply(skin.matrixWorld);
    // Check the curved joints during pickup, at full tilt on each side and at level.
    const rails = i < 47 || [240, 420, 570].includes(i)
      ? bar.parent.children
          .filter((o) => o.name === 'life-can-return')
          .flatMap((o) => o.geometry.parameters.path.getPoints(60).map((p) => p.sub(bar.position)))
      : null;
    if (rails) assert.equal(rails.length, 122);
    for (const { part, index } of pads) {
      let gap = Infinity;
      for (let j = 0; j < part.vertexCount; j++) {
        skin.getVertexPosition(part.vertexStart + j, v).applyMatrix4(matrix);
        gap = Math.min(gap, Math.max(Math.hypot(v.x, v.z) - 1.25, Math.abs(v.y) - 8.5));
        if (rails) for (const p of rails) railGap = Math.min(railGap, v.distanceTo(p) - 1);
      }
      min = Math.min(min, gap);
      if (i >= 47 && index >= 0) gaps[index] = Math.max(gaps[index], Math.abs(gap));
    }
  }
  console.log({ gaps, min, railGap, step });
  assert.ok(min >= 0 && railGap > 0 && gaps.every((d) => d < 0.1) && step < 9);
  avatar.update(opts);
  assert.ok(thumb.position.distanceTo(saved) < 1e-6);
});

test('lifeCanHandle=off preserves the original bail', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeCanHandle=off' };
    assert.equal((await import('./life_pour.js?bail')).canHandle, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});

test('4C balcony: the watering hand carries on from the forearm, not from a folded wrist', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 60, x: balcony.end.x, z: balcony.end.y, yaw: balcony.yaw };
  const life = { ...balcony, choreography: true, weight: 1 };
  avatar.update(opts);
  const wrist = bone('palmr');
  const forearm = new T.Vector3(), elbow = new T.Vector3(), fingers = new T.Vector3(), turned = new T.Quaternion();
  let bend = 0;
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    if (life.t < 0.62) continue; // still reaching for the parked can
    wrist.getWorldPosition(forearm).sub(wrist.parent.getWorldPosition(elbow));
    fingers.set(0, 1, 0).applyQuaternion(wrist.getWorldQuaternion(turned));
    bend = Math.max(bend, (forearm.angleTo(fingers) * 180) / Math.PI);
  }
  console.log({ bend });
  assert.ok(bend < 65, `watering wrist folded ${bend.toFixed(0)} degrees`);
});

test('4C balcony: the supporting hand stays under the can with a straight wrist', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 60, x: balcony.end.x, z: balcony.end.y, yaw: balcony.yaw };
  const life = { ...balcony, choreography: true, weight: 1 };
  avatar.update(opts);
  const skin = avatar.root.getObjectByName('outfit-baked'),
    wrist = bone('palml');
  const pads = skin.userData.parts.filter((p) => /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-l/.test(p.name));
  const v = new T.Vector3(), forearm = new T.Vector3(), elbow = new T.Vector3(), turned = new T.Quaternion();
  let bend = 0, sunk = Infinity, apart = -Infinity;
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ ...opts, life });
    if (life.t < 2.2 || life.t > 12.8) continue; // reaching in and leaving
    wrist.getWorldPosition(forearm).sub(wrist.parent.getWorldPosition(elbow));
    v.set(0, 1, 0).applyQuaternion(wrist.getWorldQuaternion(turned));
    bend = Math.max(bend, (forearm.angleTo(v) * 180) / Math.PI);
    if (i % 6) continue;
    const can = avatar.root.getObjectByName('life-watering-can');
    let gap = Infinity;
    for (const pad of pads)
      for (let j = 0; j < pad.vertexCount; j++) {
        can.worldToLocal(skin.localToWorld(skin.getVertexPosition(pad.vertexStart + j, v)));
        gap = Math.min(gap, Math.max(Math.hypot(v.x, v.z) - (7.85 - 0.02 * v.y), Math.abs(v.y) - 7.5));
      }
    sunk = Math.min(sunk, gap);
    apart = Math.max(apart, gap);
  }
  console.log({ bend, sunk, apart });
  assert.ok(bend < 65, `supporting wrist folded ${bend.toFixed(0)} degrees`);
  assert.ok(sunk > -0.1 && apart < 0.7, `supporting hand ${sunk.toFixed(2)}..${apart.toFixed(2)} cm from the can`);
});

test('4C balcony: the pouring elbow stays beside the ribs, not behind the back', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const opts = { visible: true, dt: 1 / 20, x: balcony.end.x, z: balcony.end.y, yaw: balcony.yaw };
  const z = (name) => avatar.root.worldToLocal(bone(name).getWorldPosition(new T.Vector3())).z;   // +z is behind him
  let back = -Infinity;
  for (let i = 0; i <= 600; i++) {
    avatar.update({ ...opts, life: { ...balcony, choreography: true, t: i / 20, weight: 1 } });
    if (i >= 40) back = Math.max(back, z('lowerarmr') - z('torso'));
  }
  assert.ok(back < 4.5, `elbow ${back.toFixed(1)} cm behind the chest`);
});
