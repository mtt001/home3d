import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);

test('from the book to the iPad his hands do not wait there empty', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const book = station('read', model.furniture, nav, nav.spawn()), pad = station('pad', model.furniture, nav, nav.spawn());
  const at = [new T.Vector3(), new T.Vector3()], was = [new T.Vector3(), new T.Vector3()], dt = 1 / 60;
  const step = (a, id, t, weight) => {
    avatar.update({ x: a.seat.x, z: a.seat.y, yaw: a.yaw, visible: true, dt, seated: true, seatOffset: a.seat.seatOffset,
      life: { ...a, id, choreography: true, t, weight } });
    let size = 0, speed = 0;
    avatar.root.traverseVisible(o => { if (o.name === 'life-reader') size = Math.max(size, o.scale.x); });
    for (const [i, name] of ['palml', 'palmr'].entries()) {
      bone(name).getWorldPosition(at[i]);
      speed = Math.max(speed, at[i].distanceTo(was[i]) / dt);
      was[i].copy(at[i]);
    }
    return { size, speed };
  };
  for (let i = 0; i <= 360; i++) step(book, 'read', i * dt, Math.min(1, i * dt * 1.6));
  for (let i = 1; i * dt <= .625; i++) step(book, 'read', 6 + i * dt, Math.max(0, 1 - i * dt * 1.6));
  let empty = 0, size = 0;
  for (let i = 1; i <= 150; i++) {
    const now = step(pad, 'pad', i * dt, Math.min(1, i * dt * 1.6));
    if (now.size < .2 && now.speed < 5) empty += dt;
    size = now.size;
  }
  assert.equal(size, 1);
  assert.ok(empty <= .2, `${empty.toFixed(2)} s with his hands still and nothing in them`);
});
