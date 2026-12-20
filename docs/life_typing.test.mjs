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
      const eye = head.localToWorld(new T.Vector3(0, 0.211, 0.256));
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
