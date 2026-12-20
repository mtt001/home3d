import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test('4C TV: lift from cushion, point at screen, press and lower', { skip }, async (ctx) => {
  const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(M, () => M.furniture);
  const a = station('tv', M.furniture, nav, nav.spawn()),
    p = a.seat;
  const { avatar, THREE: T, bone } = await load();
  const wall = M.openings.find((f) => f.type === 'tvwall');
  const screen = new T.Object3D();
  screen.position.set(
    wall.x0 + wall.t / 2 + 12.8,
    wall.tableTop + wall.tvH / 2 + 2,
    wall.y0 - wall.leftPlatformW - wall.leftCabinetW - wall.nicheW / 2,
  );
  const old = globalThis.__tvScreenMesh;
  globalThis.__tvScreenMesh = screen;
  ctx.after(() => {
    if (old) globalThis.__tvScreenMesh = old;
    else delete globalThis.__tvScreenMesh;
  });
  const outfit = avatar.root.getObjectByName('outfit-baked');
  const part = outfit.userData.parts.find((o) => o.name === 'outfit-thumb-r');
  const pose = { ...a, weight: 1, choreography: true };
  const v = new T.Vector3(),
    forward = new T.Vector3(),
    tip = new T.Vector3(),
    prev = new T.Vector3(),
    eye = new T.Vector3(),
    head = bone('head');
  let step = 0,
    gap = 0,
    aim = 0,
    forearm = 0,
    frames = 0,
    lowest = Infinity,
    angle = 0,
    look = 0;
  const last = new T.Vector3();
  for (let i = 0; i < 600; i++) {
    const t = (pose.t = i / 60);
    avatar.update({
      x: p.x,
      z: p.y,
      yaw: a.yaw,
      visible: true,
      seated: true,
      seatOffset: p.seatOffset,
      life: pose,
      dt: 1 / 60,
    });

    const remote = avatar.root.getObjectByName('life-remote');
    const key = remote.getObjectByName('life-remote-key');
    const led = remote.getObjectByName('life-remote-led');
    remote.localToWorld(tip.set(0, 0, -9.3));
    forward.set(0, 0, 1).transformDirection(head.matrixWorld);
    if (i > 130) {
      step = Math.max(step, prev.distanceTo(tip));
      angle = Math.max(angle, (last.angleTo(forward) * 180) / Math.PI);
    }
    last.copy(forward);
    prev.copy(tip);
    if (t > 4.9 && t < 5.6) {
      head.localToWorld(eye.set(0, 0.211, 0.256));
      look = Math.max(look, (forward.angleTo(v.copy(screen.position).sub(eye)) * 180) / Math.PI);
      const elbow = bone('lowerarmr').getWorldPosition(v);
      const palm = bone('palmr').getWorldPosition(eye);
      forward.subVectors(palm, elbow);
      forearm = Math.max(forearm, (forward.angleTo(v.subVectors(screen.position, palm)) * 180) / Math.PI);
      aim = Math.max(
        aim,
        (forward.set(0, 0, -1).transformDirection(remote.matrixWorld).angleTo(v.copy(screen.position).sub(tip)) *
          180) /
          Math.PI,
      );
    }
    if (i < 282 || i > 350) continue;
    let hit = 10,
      deep = 10;

    for (let j = 0; j < part.vertexCount; j++) {
      key.worldToLocal(outfit.localToWorld(outfit.getVertexPosition(part.vertexStart + j, v)));
      hit = Math.min(hit, Math.hypot(v.y - 0.29, Math.max(0, Math.hypot(v.x, v.z) - 1.04)));
      v.add(key.position);
      deep = Math.min(deep, Math.max(v.y - 0.9, Math.abs(v.x) - 2.3));
    }
    lowest = Math.min(lowest, deep);
    if (t >= 5.1 && t <= 5.35) {
      gap = Math.max(gap, hit);
      frames++;
      assert.ok(led.material.emissive.g > 1 && key.position.y < 1.1);
    }
    if (t < 4.84 || t > 5.63) assert.ok(hit > 0.45 && key.position.y > 1.3 && !led.material.emissive.g);
  }
  console.log({ frames, step, gap, aim, forearm, look, lowest, angle });
  assert.ok(frames >= 14 && gap < 0.08 && lowest > -0.01);
  assert.ok(forearm < 2, 'elbow to wrist should point at the screen throughout the press');
  assert.ok(aim < 0.3 && look < 2 && step < 1.8 && angle < 2.5);
  delete globalThis.__tvScreenMesh;
  avatar.update({
    x: p.x,
    z: p.y,
    yaw: a.yaw,
    visible: true,
    seated: true,
    seatOffset: p.seatOffset,
    life: { ...pose, t: 5.2 },
    dt: 1 / 60,
  });
  assert.ok(Number.isFinite(avatar.root.getObjectByName('life-remote').getWorldPosition(v).x));
});

test('TV handset rests level on both saddles before pickup and after release', { skip }, async () => {
  const { returnTime } = await import('./life_remote.js');
  const { avatar, THREE: T, bone } = await load();
  for (let i = 0; i < 90; i++) avatar.update({ visible: true, yaw: 0, x: 0, z: 78, dt: 1 / 60 });
  const pose = { id: 'tv', weight: 1, seat: {}, choreography: true };
  const v = new T.Vector3();
  const previous = new T.Vector3();
  let step = 0;
  for (let i = 0; i <= 420; i++) {
    pose.t = Math.min(5.2, i / 60);
    pose.weight = Math.min(1, i / 37);
    if (i >= 312) pose.remoteReturn = Math.min(returnTime, (i - 312) / 60);
    avatar.update({ visible: true, seated: true, yaw: 0, x: 0, z: 0, life: pose, dt: 1 / 60 });
    const body = avatar.root.getObjectByName('life-remote');
    const tray = avatar.root.getObjectByName('life-remote-tray');
    const center = body.getWorldPosition(v);
    if (i) step = Math.max(step, center.distanceTo(previous));
    previous.copy(center);
    if (i <= 92 || i >= 361) {
      for (const z of [-7, 7]) {
        tray.worldToLocal(body.localToWorld(v.set(0, -0.9, z)));
        assert.ok(v.distanceTo(new T.Vector3(0, 0, z)) < 0.05, i + ' ' + v.toArray());
      }
    }
    if (i === 312) assert.ok(center.y > 90);
    if (i === 420) assert.ok(bone('palmr').getWorldPosition(v).distanceTo(previous) > 10);
  }
  console.log({ step });
  assert.ok(step < 2);
});
