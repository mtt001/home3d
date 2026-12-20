import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { makeDogBrain } from './dog_brain.js';

const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const a = station('read', M.furniture, nav, nav.spawn());
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);

test('reader turns an unstretched sheet by its edge with the real right palm', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const dt = 1 / 60;
  let peak = 0,
    previous,
    step = 0;
  for (let i = 0; i <= 610; i++) {
    const t = i * dt;
    avatar.update({
      x: a.seat.x,
      z: a.seat.y,
      visible: true,
      dt,
      yaw: a.yaw,
      seated: true,
      seatOffset: a.seat.seatOffset,
      life: { ...a, choreography: true, weight: 1, t },
    });
    const leaf = avatar.root.getObjectByName('life-leaf');
    const palm = bone('palmr').getWorldPosition(new T.Vector3());
    if (t > 3) step = Math.max(step, palm.distanceTo(previous));
    previous = palm;
    if (t < 5 || t > 6.6) continue;
    const pos = leaf.geometry.attributes.position;
    const edge = new T.Vector3().fromBufferAttribute(pos, 16);
    edge.y = -3;
    let length = 0;
    for (let j = 1; j <= 16; j++)
      length += Math.hypot(pos.getX(j) - pos.getX(j - 1), pos.getZ(j) - pos.getZ(j - 1));
    assert.ok(Math.abs(length - 14.6) < 0.001);
    if (i === 348) assert.ok(edge.z > 14 && Math.abs(edge.x) < 0.01);
    const error = leaf.localToWorld(edge).distanceTo(palm);
    peak = Math.max(peak, error);
  }

  assert.ok(peak < 0.1, 'rim error in cm ' + peak);
  assert.ok(step < 1, 'palm step in cm ' + step);
});

test('lap dog raises her gaze, then lowers it before the next cycle', () => {
  const brain = makeDogBrain(M, structuredClone(M.furniture));
  const owner = { ...a.seat, yaw: a.yaw, id: 'read' };
  const room = { life: true, ownerActivity: owner };
  brain.setLivingRoom(room);
  const heights = [];
  for (let i = 0; i < 380; i++) {
    owner.t = i / 20;
    brain.update(0.05);
    const p = brain.poses.find((p) => p.id === '狗-2');
    if (i >= 300 && p.focus?.height != null) {
      assert.equal(p.elevation, 56);
      heights.push(p.focus.height);
    }
    if (i === 370) assert.equal(p.focus?.height, undefined);
  }
  assert.ok(heights.length > 30);
  assert.equal(Math.max(...heights), 101);
});

test('lifeRead=off keeps the original reading pose available', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeRead=off' };
    const classic = await import('./life_read.js?fallback');
    assert.equal(classic.pageTurns, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});

test('Sara rests across both thighs and raises only her chin through two turns', { skip }, async () => {
  const { pathToFileURL } = await import('node:url');
  const T = await import(pathToFileURL(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE));
  const { makeDogRig } = await import('./dog_rig.js');
  const { root, update } = makeDogRig(
    T,
    M.furniture.find((item) => item.id === '狗-2'),
  );
  const head = root.getObjectByName('head');
  const brain = makeDogBrain(M, structuredClone(M.furniture));
  const owner = { ...a.seat, yaw: a.yaw, id: 'read' };
  const room = { life: true, needs: true, ownerActivity: owner };
  brain.setLivingRoom(room);
  const yaw = [],
    pitch = [];
  for (let i = 0; i <= 560; i++) {
    owner.t = i / 20;
    brain.update(0.05);
    const p = brain.poses.find((p) => p.id === '狗-2');
    const f = p.focus;
    root.position.y = p.elevation || 0;
    update(0.05, { ...p, viewTarget: f && { x: f.x, z: f.y, y: f.height } });
    if (i < 280) continue;
    assert.equal(p.state, 'down');
    assert.equal(p.airborne, false);
    assert.equal(p.elevation, 56);
    assert.ok(Math.cos(p.heading - owner.yaw) > 0.99999);
    const dx = p.x - owner.x,
      dy = p.y - owner.y;
    assert.ok(Math.abs(dx * Math.cos(owner.yaw) + dy * Math.sin(owner.yaw)) < 0.01);
    assert.ok(Math.abs(dx * Math.sin(owner.yaw) - dy * Math.cos(owner.yaw) - 15) < 0.01);
    yaw.push(head.rotation.y);
    pitch.push(head.rotation.z);
  }
  const span = (values) => Math.max(...values) - Math.min(...values);
  assert.ok(span(yaw) < 0.07);
  assert.ok(pitch[46] - pitch[0] > 0.26);
  assert.ok(pitch[246] - pitch[200] > 0.26);
  room.ownerActivity = null;
  for (let i = 0; i < 20; i++) brain.update(0.05);
  assert.equal(brain.poses.find((p) => p.id === '狗-2').elevation, 0);
});
