import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C supper: the centre slice transfers once at full size and alternates on the second bite', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const p = life.seat;
  const opts = { visible: true, dt: 1 / 60, x: p.x, z: p.y, yaw: life.yaw, seated: true, seatOffset: p.seatOffset, life };
  let first, last, count = 0;
  const spot = new T.Vector3(), delta = new T.Vector3();
  for (let frame = 0; frame <= 580; frame++) {
    life.t = frame / 60;
    avatar.update(opts);
    const centre = avatar.root.getObjectByName('life-supper-centre');
    const food = avatar.root.getObjectByName('life-bite');
    assert.ok(!centre.visible || !food.visible);
    if (frame === 150 || frame === 426) {
      assert.ok(centre.visible);
      last = centre.geometry;
      if (first) assert.notEqual(last, first);
      else first = last;
      const rice = centre.parent;
      assert.equal(new Set(rice.children.map(m => m.geometry)).size, 5);
      assert.equal(rice.children.length, 8);
    }
    if (frame === 157 || frame === 433) centre.getWorldPosition(spot);
    if (frame === 158 || frame === 434) {
      assert.ok(food.visible && food.geometry === last);
      assert.equal(food.scale.x, centre.scale.x);
      assert.ok(food.getWorldPosition(delta).distanceTo(spot) < 0.1);
      count++;
    }
    if (frame === 216 || frame === 492) {
      assert.ok(food.visible && !centre.visible);
      assert.ok(centre.parent.worldToLocal(food.getWorldPosition(delta)).y > 14);
    }
  }
  assert.equal(count, 2);
});

test('supper toppings overlap on one side without blocking the pickup or crossing the rim', { skip }, async () => {
  const T = await import(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
  const { supper } = await import('./life_supper.js');
  const rice = new T.Group();
  supper(T, rice, new T.Group(), (parent, geo, color, x, y, z) => {
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  });
  rice.updateMatrixWorld(true);
  const centre = rice.getObjectByName('life-supper-centre');
  const side = rice.children.filter(m => m !== centre);
  const v = new T.Vector3();
  for (const m of side) {
    const pos = m.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrix);
      assert.ok(Math.hypot(v.x, v.z) < 7);
    }
  }
  // Sample the actual silhouettes, including the open centres of the strips.
  const ray = new T.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  let total = 0, covered = 0, layered = 0, left = 0;
  for (let x = -7; x <= 7; x += 0.25) for (let z = -7; z <= 7; z += 0.25) {
    if (Math.hypot(x, z) > 7) continue;
    total++;
    ray.ray.origin.set(x, 5, z);
    const hits = ray.intersectObjects(side, false);
    if (!hits.length) continue;
    assert.ok(Math.hypot(x - centre.position.x, z - centre.position.z) >= 1.55);
    covered++;
    if (x < 0) left++;
    if (hits.length > 1 && hits[0].object !== hits[1].object) layered++;
  }
  assert.ok(covered / total > 0.25 && covered / total < 0.60);
  assert.ok(layered / total > 0.05);
  assert.ok(left / covered > 0.6);
});

test('4C dinner: eight distinct pickups, then rice, with the same portions on seek', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const p = life.seat;
  const opts = { visible: true, dt: 1 / 60, x: p.x, z: p.y, yaw: life.yaw, seated: true, seatOffset: p.seatOffset, life };
  const picked = new Set();
  const tip = new T.Vector3(), other = new T.Vector3(), grip = new T.Vector3();
  let source, worst = 0;
  for (let frame = 0; frame <= 2410; frame++) {
    life.t = frame / 60;
    avatar.update(opts);
    const beat = Math.max(0, frame - 138);
    const cycle = Math.floor(beat / 276), tick = beat % 276;
    const rice = avatar.root.getObjectByName('life-dinner-bowl').children[0];
    const food = avatar.root.getObjectByName('life-bite');
    const count = rice.children.filter(m => m.visible).length;
    assert.equal(count, Math.max(0, 8 - cycle - Number(tick >= 20)));
    if (tick === 19 && cycle < 8) {
      source = rice.getObjectByName('life-supper-centre');
      assert.ok(source.visible && !picked.has(source));
      picked.add(source);
    }
    if (tick < 20 || tick > 126) continue;
    assert.ok(food.visible);
    if (cycle >= 8) {
      assert.equal(food.material.map, rice.material.map);
      continue;
    }
    assert.ok(!source.visible && food.geometry === source.geometry);
    const [a, b] = food.parent.children;
    a.localToWorld(tip.set(0, 0, -12));
    b.localToWorld(other.set(0, 0, -12));
    food.localToWorld(grip.set([2, 3, 5].includes(cycle) ? 1.35 : 0, 0, 0));
    worst = Math.max(worst, tip.lerp(other, 0.5).distanceTo(grip));
  }
  assert.equal(picked.size, 8);
  assert.ok(worst < 0.4, 'tip to grip distance in cm: ' + worst);
  for (const [t, expected] of [[3.5, 7], [36, 0], [2.3 + 7 * 4.6, 1], [14, 5], [41, 0], [2, 8]]) {
    life.t = t;
    avatar.update(opts);
    const rice = avatar.root.getObjectByName('life-dinner-bowl').children[0];
    assert.equal(rice.children.filter(m => m.visible).length, expected);
  }
});

test('4C rice: five pickups lower the surface under the tips, never the rim, and rewind exactly', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const p = life.seat;
  const opts = { visible: true, dt: 1 / 60, x: p.x, z: p.y, yaw: life.yaw, seated: true, seatOffset: p.seatOffset, life };
  const tip = new T.Vector3(), other = new T.Vector3();
  const heights = attr => Array.from({ length: attr.count }, (_, i) => attr.getY(i));
  let initial, last, pos, pickup, first, version, maxStep = 0;
  let originalMap, originalUV, originalNormals, biteMesh;
  const nearest = new T.Vector3();
  const tipGap = [0, 0];
  const depths = [];
  for (let frame = 0; frame <= 3800; frame++) {
    life.t = frame / 60;
    avatar.update(opts);
    const rice = avatar.root.getObjectByName('life-dinner-bowl').children[0];
    if (!frame) {
      pos = rice.geometry.attributes.position;
      originalMap = rice.material.map.image.data.slice();
      originalUV = rice.geometry.attributes.uv.array.slice();
      originalNormals = rice.geometry.attributes.normal.array.slice();
      assert.equal(rice.material.vertexColors, false);
      assert.equal(rice.geometry.attributes.color, undefined);
      initial = last = heights(pos);
      version = pos.version;
    }
    const beat = frame - 138 - 8 * 276;
    if (beat <= 31) {
      assert.equal(pos.version, version);
      continue;
    }
    const tick = beat % 276;
    if (tick === 32) {
      const [a, b] = avatar.root.getObjectByName('life-bite').parent.children;
      a.localToWorld(tip.set(0, 0, -12));
      b.localToWorld(other.set(0, 0, -12));
      rice.worldToLocal(tip.lerp(other, 0.5));
      pickup = last;
    }
    if (tick >= 36 && tick <= 126) {
      const bite = avatar.root.getObjectByName('life-bite');
      biteMesh ??= bite.geometry;
      assert.ok(bite.visible && bite.geometry === biteMesh && !bite.children.length);
      const points = biteMesh.attributes.position;
      for (const [j, stick] of bite.parent.children.slice(0, 2).entries()) {
        bite.worldToLocal(stick.localToWorld(other.set(0, 0, -12)));
        let gap = Infinity;
        for (let k = 0; k < points.count; k++) {
          gap = Math.min(gap, nearest.fromBufferAttribute(points, k).distanceTo(other));
        }
        tipGap[j] = Math.max(tipGap[j], gap);
      }
    }
    if (pos.version !== version) {
      assert.ok(tick >= 32 && tick <= 53 && beat < 5 * 276);
      version = pos.version;
      const now = heights(pos);
      for (let i = 0; i < now.length; i++) {
        // Only the displaced lip can rise. The excavated floor never refills.
        if (last[i] < initial[i]) assert.ok(now[i] <= last[i]);
        assert.ok(now[i] <= initial[i] + 0.321 && now[i] > -1.9);
        if (Math.hypot(pos.getX(i), pos.getZ(i)) > 5) assert.equal(now[i], initial[i]);
        maxStep = Math.max(maxStep, Math.abs(last[i] - now[i]));
      }
      last = now;
    }
    if (tick === 54 && beat < 5 * 276) {
      const normals = rice.geometry.attributes.normal;
      for (let i = 0; i < normals.count; i++) {
        assert.ok(normals.getY(i) > 0.8, 'avoid steep shading across the grains');
      }
      assert.deepEqual(rice.material.map.image.data, originalMap);
      assert.deepEqual(rice.geometry.attributes.uv.array, originalUV);
      assert.equal(rice.material.color.getHex(), 0xffffff);
      assert.equal(rice.geometry.attributes.color, undefined);
      assert.ok(last.some((y, i) => y - initial[i] > 0.2));
      const drops = last.map((y, i) => pickup[i] - y);
      const peak = drops.indexOf(Math.max(...drops));
      assert.ok(Math.hypot(pos.getX(peak) - tip.x, pos.getZ(peak) - tip.z) < 1);
      depths.push(drops[peak]);
      if (beat < 276) first = last;
    }
  }
  assert.ok(maxStep < 0.09);
  assert.equal(depths.length, 5);
  assert.ok(depths.every(d => d > 0.4));
  // The tapered end face has a 1.7 mm radius and 12 sides.
  assert.ok(tipGap.every(gap => gap > 0 && gap < 0.17 * Math.cos(Math.PI / 12)));
  console.log({ depths, maxStep, tipGap });
  for (const [t, expected] of [[3600, last], [2, initial], [41, first], [62, last]]) {
    life.t = t;
    avatar.update(opts);
    assert.deepEqual(heights(pos), expected);
    if (expected === initial) {
      const rice = avatar.root.getObjectByName('life-dinner-bowl').children[0];
      assert.deepEqual(rice.geometry.attributes.normal.array, originalNormals);
    }
  }
});
