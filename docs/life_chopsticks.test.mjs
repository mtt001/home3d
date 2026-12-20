import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { chopstickGeometry } from './life_chopsticks.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('plain chopsticks remain available without vertex buffer support', () => {
  assert.equal(chopstickGeometry({}), null);
});

test('4C dinner: tapered chopsticks stay against both sides of each vegetable as it turns', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const life = { ...station('eat', model.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const { avatar, THREE: T } = await load();
  const p = life.seat;
  const opts = { visible: true, dt: 1 / 60, x: p.x, z: p.y, yaw: life.yaw, seated: true, seatOffset: p.seatOffset, life };
  const a = new T.Vector3(), b = new T.Vector3(), ray = new T.Raycaster();
  let farthest = 0, n = 0, shaft;
  for (let i = 0; i < 2346; i++) {
    life.t = i / 60;
    avatar.update(opts);
    const t = (i - 138) % 276;
    if (t < 36 || t > 126) continue;
    const food = avatar.root.getObjectByName('life-bite');
    const [l, r] = food.parent.children;
    shaft ??= l.geometry;
    assert.ok(food.visible && l.geometry === shaft && r.geometry === shaft);
    food.updateWorldMatrix(true, false);
    l.localToWorld(a.set(0, 0, -12));
    r.localToWorld(b.set(0, 0, -12));
    assert.ok(a.distanceTo(b) > 0.8);
    // Cast inwards from beyond each end face along the line of closure.
    for (const end of [a, b]) {
      ray.ray.direction.subVectors(end === a ? b : a, end).normalize();
      ray.ray.origin.copy(end).addScaledVector(ray.ray.direction, -4);
      const [hit] = ray.intersectObject(food, false);
      assert.ok(hit, 'missed food at frame ' + i);
      farthest = Math.max(farthest, hit.distance - 4);
      n++;
    }
  }
  assert.equal(n, 8 * 91 * 2);
  const { position, color } = shaft.attributes;
  assert.equal(position.count, color.count);
  assert.ok(shaft.index.count / 3 <= 320 && !shaft.groups.length);
  let radius = Infinity;
  for (let i = 0; i < position.count; i++) {
    if (position.getZ(i) === -12) radius = Math.min(radius, Math.hypot(position.getX(i), position.getY(i)));
  }
  shaft.computeBoundingBox();
  assert.ok(Math.abs(shaft.boundingBox.max.y - 0.325) < 1e-5);
  assert.ok(Math.abs(radius - 0.17) < 1e-5);
  assert.ok(farthest < radius * Math.cos(Math.PI / 12));
  console.log({ farthest, n });
});
