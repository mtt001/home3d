import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);

for (const id of ['read', 'pad']) test(id + ': told to stop, it stays at his hand and shrinks there', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const a = station(id, model.furniture, nav, nav.spawn()), palm = new T.Vector3(), rim = new T.Vector3();
  const offset = id === 'read' ? [-18, -8, -3] : [-15, -5, 3.5];
  let frame, size;
  for (let i = 0; i <= 160; i++) {
    const t = i / 60, weight = Math.min(1, t * 1.6, Math.max(0, (160 - i) / 40));
    avatar.update({
      x: a.seat.x, z: a.seat.y, yaw: a.yaw, visible: true, dt: 1 / 60, seated: true, seatOffset: a.seat.seatOffset,
      life: { ...a, id, choreography: true, t, weight },
    });
    // The other one's frame stays in the scene, hidden.
    frame = null;
    avatar.root.traverseVisible(o => { if (o.name === 'life-reader') frame = o; });
    if (i < 120 || weight <= 0) continue;
    assert.ok(frame.scale.x <= (size ?? 1) + 1e-9, 'only gets smaller');
    size = frame.scale.x;
    const gap = frame.localToWorld(rim.fromArray(offset)).distanceTo(bone('palml').getWorldPosition(palm));
    assert.ok(gap < 4, `${gap.toFixed(1)} cm from his hand at frame ${i}`);
  }
  assert.ok(size < .1, `size ${size} at the end`);
});

for (const id of ['read', 'pad']) test(id + ': it grows out of his left hand and never pops up or jumps', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const a = station(id, model.furniture, nav, nav.spawn()), palm = new T.Vector3(), rim = new T.Vector3();
  const offset = id === 'read' ? [-18, -8, -3] : [-15, -5, 3.5];
  let size = 0, last = null, frame = null;
  for (let i = 0; i <= 190; i++) {
    const t = i / 60;
    avatar.update({ x: a.seat.x, z: a.seat.y, yaw: a.yaw, visible: true, dt: 1 / 60, seated: true, seatOffset: a.seat.seatOffset,
      life: { ...a, id, choreography: true, t, weight: Math.min(1, t * 1.6) } });
    frame = null;
    avatar.root.traverseVisible(o => { if (o.name === 'life-reader') frame = o; });
    if (!frame) continue;
    assert.ok(frame.scale.x - size < .1, `size ${size} to ${frame.scale.x} at frame ${i}`);
    size = frame.scale.x;
    const at = frame.localToWorld(new T.Vector3());
    if (last) assert.ok(at.distanceTo(last) < 2, `moved ${at.distanceTo(last).toFixed(1)} cm at frame ${i}`);
    last = at;
    const gap = frame.localToWorld(rim.fromArray(offset)).distanceTo(bone('palml').getWorldPosition(palm));
    assert.ok(gap < 1, `${gap.toFixed(1)} cm from his hand at frame ${i}`);
  }
  assert.equal(size, 1);
});
