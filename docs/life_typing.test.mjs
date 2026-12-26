import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { createNav } from './fpv_nav.js';
import { station } from './owner_life.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('4C desk: both index and middle fingertips meet their own moving keys and release to reread', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(M, () => M.furniture);
  const life = { ...station('desk', M.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const v = new T.Vector3(), key = new T.Vector3(), matrix = new T.Matrix4();
  const head = bone('head'), previous = new T.Vector3();
  const tips = ['l-0', 'r-0', 'l-1', 'r-1'].map(id =>
    mesh.userData.parts.find(p => p.name === 'outfit-finger-' + id + '-c'));
  const hits = [0, 0, 0, 0];
  let gap = 0, step = 0, lowest = Infinity, start, reread;
  for (let i = 0; i < 420; i++) {
    life.t = i / 60;
    avatar.update({ x: life.seat.x, z: life.seat.y, yaw: life.yaw, life, visible: true, dt: 1 / 60,
      seated: true, seatOffset: life.seat.seatOffset });
    if (i < 60) continue;
    const board = avatar.root.getObjectByName('life-keyboard');
    const keys = board.children.find(m => m.isInstancedMesh);
    v.set(0, 0, 1).transformDirection(head.matrixWorld);
    if (i > 60) step = Math.max(step, previous.angleTo(v) * 180 / Math.PI);
    previous.copy(v);
    const page = avatar.root.getObjectByName('life-typing-page');
    if (i === 60) {
      start = page.children[0].count;
      const desk = M.furniture.find(f => f.id === life.itemId);
      for (const x of [-15, 15]) for (const z of [-5.5, 5.5]) {
        board.localToWorld(v.set(x, 0, z));
        assert.ok(Math.abs(v.x - desk.x) <= desk.w / 2 && Math.abs(v.z - desk.y) <= desk.d / 2);
      }
    }
    if (i === 360) {
      assert.equal(page.children[0].count, start + 12);
      const target = page.getWorldPosition(new T.Vector3());
      assert.ok(target.distanceTo(new T.Vector3(721.6, 114, 659.5)) < 0.01);
      const eye = head.localToWorld(new T.Vector3(0, 0.175, 0.256));
      reread = v.angleTo(target.sub(eye)) * 180 / Math.PI;
      assert.ok(reread < 2);
    }
    for (const [j, p] of tips.entries()) {
      keys.getMatrixAt([46, 51, 31, 38][j], matrix);
      key.setFromMatrixPosition(matrix);
      let distance = Infinity;
      for (let k = 0; k < p.vertexCount; k++) {
        board.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(p.vertexStart + k, v)));
        const dy = v.y - key.y - 0.295;
        lowest = Math.min(lowest, dy);
        distance = Math.min(distance, Math.hypot(dy, Math.max(0, Math.abs(v.x - key.x) - 0.885),
          Math.max(0, Math.abs(v.z - key.z) - 0.845)));
      }
      if (key.y < 1.05) {
        gap = Math.max(gap, distance);
        hits[j]++;
      }
      if (i > 315 && i < 410) assert.ok(key.y > 1.28 && distance > 0.2);
    }
  }
  console.log({ hits, gap, lowest, step, reread });
  assert.ok(hits.every(n => n >= 5) && gap < 0.07 && lowest > -0.06 && step < 2.5);
});

test('4C desk: land, hold the mouse button through two opposite drags and return to typing', { skip }, async () => {
  const { avatar, THREE: T, bone } = await load();
  const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(M, () => M.furniture);
  const life = { ...station('desk', M.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const tip = mesh.userData.parts.find(p => p.name === 'outfit-finger-r-0-c');
  const last = new T.Vector3(), v = new T.Vector3();
  let previous, step = 0, gap = 0, travel = 0;
  const hits = [0, 0];
  for (let i = 0; i <= 840; i++) {
    life.t = i / 60;
    avatar.update({ x: life.seat.x, z: life.seat.y, yaw: life.yaw, life, visible: true, dt: 1 / 60,
      seated: true, seatOffset: life.seat.seatOffset });
    if (i < 245) continue;
    const button = avatar.root.getObjectByName('life-mouse-button');
    const selection = avatar.root.getObjectByName('life-selection');
    if (i === 360) {
      const desk = M.furniture.find(f => f.id === life.itemId);
      const clamp = avatar.root.getObjectByName('life-mouse-clamp');
      const bounds = new T.Box3().setFromObject(clamp);
      const front = desk.y - desk.d / 2;
      assert.ok(bounds.min.z < front && bounds.max.z > front && bounds.max.z < front + 2);
      assert.ok(bounds.min.x > desk.x - desk.w / 2 && bounds.max.x < desk.x + desk.w / 2 - 5);
      for (const side of ['l', 'r']) {
        assert.ok(bounds.distanceToPoint(bone('lowerleg' + side).getWorldPosition(v)) > 12);
      }
    }
    const mouse = button.parent;
    const { x } = mouse.position;
    const wrist = bone('palmr').getWorldPosition(v);
    if (previous != null) {
      step = Math.max(step, last.distanceTo(wrist));
      travel = Math.max(travel, Math.abs(x - previous));
      if (Math.abs(x - previous) > 0.001) assert.ok(button.position.y < 2.28);
    }
    previous = x;
    last.copy(wrist);
    if (button.position.y < 2.28) {
      let nearest = Infinity;
      for (let k = 0; k < tip.vertexCount; k++) {
        button.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(tip.vertexStart + k, v)));
        nearest = Math.min(nearest, Math.hypot(v.y - 0.23, Math.max(0, Math.abs(v.x) - 1.45),
          Math.max(0, Math.abs(v.z) - 2.05)));
      }
      gap = Math.max(gap, nearest);
      hits[i < 500 ? 0 : 1]++;
    }
    if (i === 380 || i === 740) {
      assert.ok(selection.visible && selection.scale.x > 21.9);
      assert.ok(Math.abs(x - (i === 380 ? 24.8 : 20.2)) < 0.01);
    }
    if (i === 423 || i === 783) {
      assert.ok(!selection.visible && button.position.y > 2.44);
      assert.ok(avatar.root.worldToLocal(v.copy(wrist)).x < 8);
    }
  }
  console.log({ hits, gap, travel, step });
  assert.ok(hits.every(n => n > 35) && gap < 0.05 && step < 1.7 && travel < 0.22);
});

test('4C desk: replace the selected caption on key contact and change the scene once per phrase', { skip }, async () => {
  // Both captions are only shown in the Taipei afternoon; keep the test off the wall clock.
  const real = Date.now;
  Date.now = () => Date.UTC(2026, 11, 24, 6);
  try {
  const { avatar, THREE: T } = await load();
  const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(M, () => M.furniture);
  const life = { ...station('desk', M.furniture, nav, nav.spawn()), weight: 1, choreography: true };
  const matrix = new T.Matrix4();
  const snapshot = t => {
    life.t = t;
    avatar.update({ x: life.seat.x, z: life.seat.y, yaw: life.yaw, life, visible: true, dt: 1 / 60,
      seated: true, seatOffset: life.seat.seatOffset });
    const page = avatar.root.getObjectByName('life-typing-page');
    const ink = page.getObjectByName('life-walk-note');
    const selection = page.getObjectByName('life-selection');
    assert.ok(ink.count <= ink.instanceMatrix.count);
    const strokes = [];
    for (let i = 0; i < ink.count; i++) {
      ink.getMatrixAt(i, matrix);
      if (matrix.elements[13] < -6) strokes.push(matrix.elements.slice());
    }
    return { strokes, typed: page.children[0].count, sky: page.children.find(o =>
      o.geometry?.type === 'PlaneGeometry').material.color.getHex(), selected: selection.visible && selection.scale.x };
  };
  assert.equal(snapshot(0.5).typed, 0);
  const morning = snapshot(5.2);
  assert.equal(morning.typed, 12);
  assert.ok(morning.strokes.length > 90);
  assert.ok(snapshot(6.4).selected > 49);
  assert.deepEqual(snapshot(7.1).strokes, morning.strokes);
  const first = snapshot(7.13);
  assert.equal(first.typed, 1);
  assert.equal(first.selected, false);
  assert.equal(first.sky, morning.sky);
  const evening = snapshot(11.2);
  assert.equal(evening.typed, 12);
  assert.notEqual(evening.sky, morning.sky);
  assert.notDeepEqual(evening.strokes, morning.strokes);
  assert.ok(snapshot(12.4).selected > 49);
  assert.deepEqual(snapshot(17.2), morning);
  } finally { Date.now = real; }
});
