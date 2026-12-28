import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('4C brushing follows the mouth, releases before rinsing, and keeps both grips', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const a = station('brush', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const pads = mesh.userData.parts.filter((p) =>
    /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/.test(p.name),
  );
  const v = new T.Vector3(),
    box = new T.Box3();
  const center = (name) => {
    const part = mesh.userData.parts.find((p) => p.name === name);
    box.makeEmpty();
    for (let j = 0; j < part.vertexCount; j++)
      box.expandByPoint(mesh.localToWorld(mesh.getVertexPosition(part.vertexStart + j, v)));
    return box.getCenter(new T.Vector3());
  };
  const pose = { ...a, choreography: true, weight: 1 };
  const options = { visible: true, x: a.end.x, z: a.end.y, yaw: a.yaw, dt: 1 / 60 };
  let brushGap = 0,
    rinseGap = 0,
    step = 0,
    last,
    grip = 0;
  const clear = [Infinity, Infinity],
    sweep = [];
  for (let i = 0; i <= 865; i++) {
    const t = (pose.t = i / 60);
    avatar.update({ ...options, life: pose });
    const root = avatar.root;
    const brush = root.getObjectByName('life-bristles');
    const cup = root.getObjectByName('life-rinse');
    const foam = root.getObjectByName('life-foam');
    const tip = brush.getWorldPosition(new T.Vector3());
    const rim = cup.localToWorld(new T.Vector3(0, 4.5, 3.55).applyAxisAngle(new T.Vector3(0, 1, 0), 1.4));
    if (t > 1.6) {
      step = Math.max(step, last[0].distanceTo(tip), last[1].distanceTo(rim));
      for (const side of ['L', 'R']) {
        const wrist = bone('palm' + side.toLowerCase()).getWorldPosition(v);
        grip = Math.max(
          grip,
          wrist.distanceTo(root.getObjectByName('life-' + side).getWorldPosition(new T.Vector3())),
        );
      }
    }
    last = [tip, rim];
    if (t >= 2.84 && t <= 8.6) {
      brushGap = Math.max(brushGap, tip.distanceTo(center('outfit-mouth-opening')));
      sweep.push(bone('head').worldToLocal(tip.clone()).x);
      if (t > 5) assert.ok(foam.visible);
    }
    if (t >= 10.85 && t <= 12.43) {
      rinseGap = Math.max(rinseGap, rim.distanceTo(center('outfit-lip')));
      assert.ok(!foam.visible && tip.y < rim.y - 25);
    }
    if (t >= 1.6 && i % 6 === 0) {
      for (const pad of pads) {
        const side = pad.name.split('-').includes('r') ? 1 : 0;
        const tool = side ? brush.parent : cup;
        for (let j = 0; j < pad.vertexCount; j++) {
          tool.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(pad.vertexStart + j, v)));
          const d = side
            ? Math.hypot(v.x, v.y) - 0.64
            : Math.max(Math.abs(v.y) - 4.5, Math.hypot(v.x, v.z) - (3.33 + 0.073 * v.y));
          clear[side] = Math.min(clear[side], d);
        }
      }
    }
  }
  assert.ok(pads.length > 10);
  assert.ok(Math.max(...sweep) > 0.03 && Math.min(...sweep) < -0.03);
  assert.ok(brushGap < 1.65);
  assert.ok(rinseGap < 0.1);
  assert.ok(step < 1.5 && grip < 0.1);
  assert.ok(clear.every((d) => d > -0.01 && d < 0.2));
  avatar.update({ ...options, life: null });
  assert.ok(!avatar.root.getObjectByName('life-R').parent.visible);
});

test('lifeBrush=off retains the previous routine', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeBrush=off' };
    const classic = await import('./life_brush.js?classic');
    assert.equal(classic.brushing, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});

test('restarting the toothbrush reach does not flip the right wrist', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  const nav = createNav(model, () => model.furniture);
  const a = station('brush', model.furniture, nav, nav.spawn());
  const { avatar, THREE: T, bone } = await load();
  const pose = { ...a, id: 'brush', choreography: true, weight: 1 };
  const options = { visible: true, x: a.end.x, z: a.end.y, yaw: a.yaw, dt: 1 / 60 };
  const palm = bone('palmr');
  let previous = null;
  let maxTurn = 0;
  let maxBend = 0;
  const lower = bone('lowerarmr');
  const sample = (t) => {
    pose.t = t;
    avatar.update({ ...options, life: pose });
    const current = palm.getWorldQuaternion(new T.Quaternion()).clone();
    if (previous) maxTurn = Math.max(maxTurn, angle(previous, current));
    previous = current;
    const forearm = palm.getWorldPosition(new T.Vector3()).sub(lower.getWorldPosition(new T.Vector3())).normalize();
    const fingers = new T.Vector3(0, 1, 0).applyQuaternion(current);
    maxBend = Math.max(maxBend, forearm.angleTo(fingers) * 180 / Math.PI);
    return current;
  };
  const angle = (x, y) => x.angleTo(y) * 180 / Math.PI;
  const starts = [];
  for (let cycle = 0; cycle < 3; cycle++) {
    avatar.update({ ...options, life: null });
    previous = null;
    starts.push(sample(1.4));
    const brushHand = avatar.root.getObjectByName('life-R');
    assert.ok(brushHand.rotation.x > -1.4,
      `restart ${cycle}: brush hand began at ${brushHand.rotation.x.toFixed(2)} radians`);
    for (let frame = 85; frame <= 180; frame++) sample(frame / 60);
  }
  for (let i = 1; i < starts.length; i++)
    assert.ok(angle(starts[i - 1], starts[i]) < 45,
      `restart ${i}: right wrist rotated ${angle(starts[i - 1], starts[i]).toFixed(1)} degrees`);
  assert.ok(maxTurn < 40, `right wrist flipped ${maxTurn.toFixed(1)} degrees in one frame`);
  assert.ok(maxBend < 90, `right wrist bent ${maxBend.toFixed(1)} degrees during restart`);
  avatar.update({ ...options, life: null });
});
