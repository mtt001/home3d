// Head and body turn at a person's pace, however suddenly the heading or the pose asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE';
const DT = 1/30, BODY = 140 * DT, NECK = 8.2;   // degrees a frame: at most 140 and about 240 degrees a second
const deg = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))) * 180 / Math.PI;

test('a sharp new heading turns the body and the head at a human speed, and starts at once', {skip}, async () => {
  const {load} = await import('../tools/motion_fixture.mjs');
  const {avatar, THREE, bone} = await load();
  for (const how of [{walking: true}, {seated: true}]) {
    avatar.hide();
    const step = (yaw) => {
      avatar.update({x: 0, z: 0, yaw, ...how, visible: true, dt: DT});
      avatar.root.updateMatrixWorld(true);
      const q = (o) => o.getWorldQuaternion(new THREE.Quaternion());
      return {root: q(avatar.root), neck: q(bone('torso')).invert().multiply(q(bone('head')))};
    };
    let last;
    for (let i = 0; i < 60; i++) last = step(0);
    const first = last;
    for (let i = 1; i <= 45; i++) {
      const now = step(3);
      assert.ok(deg(last.root, now.root) <= BODY, `body ${deg(last.root, now.root).toFixed(1)} deg in frame ${i}`);
      assert.ok(deg(last.neck, now.neck) <= NECK, `neck ${deg(last.neck, now.neck).toFixed(1)} deg in frame ${i}`);
      if (i === 6) assert.ok(deg(first.root, now.root) > 10, 'under way within 0.2 s');
      last = now;
    }
    assert.ok(Math.abs(avatar.root.rotation.y + 3) < .05, 'round within 1.5 s');
  }
});

test('turning out of a scene, a shoe on the floor stays where it is', {skip}, async () => {
  const {load} = await import('../tools/motion_fixture.mjs');
  const {avatar, THREE, feet} = await load();
  for (const to of [1.6, 3, -2.4]) {
    avatar.hide();
    let last, slid = 0;
    for (let i = 0; i < 105; i++) {
      avatar.update({x: 0, z: 0, yaw: i < 60 ? 0 : to, life: {id: 'wash', weight: .02, t: 9}, visible: true, dt: DT});
      avatar.root.updateMatrixWorld(true);
      const now = feet.map((f) => f.getWorldPosition(new THREE.Vector3()));
      if (i > 60) for (let k = 0; k < 2; k++)
        if (now[k].y <= 5.2 && last[k].y <= 5.2) slid += Math.hypot(now[k].x - last[k].x, now[k].z - last[k].z);
      last = now;
    }
    assert.ok(slid < 1, `${slid.toFixed(1)} cm of sliding turning to ${to}`);
  }
});

test('the head turns in the room at most 300 degrees a second, neck and body together', {skip}, async () => {
  const THREE = await import(modulePath);
  const {createNeckEase} = await import('./avatar_pivot.js');
  const chest = new THREE.Group(), head = new THREE.Group();
  chest.add(head);
  const ease = createNeckEase(THREE, head, chest);
  let body = 0, neck = 0, world = 0, speed = 0;
  for (let i = 0; i < 40; i++) {
    ease.restore();
    chest.rotation.y = body; head.rotation.y = neck;
    ease.apply(DT, false);
    const now = (body + head.rotation.y) * 180 / Math.PI, step = now - world;
    assert.ok(step <= 10.1, `${step.toFixed(1)} deg in frame ${i}`);
    assert.ok(step <= Math.max(speed, i < 12 ? 6.7 : 0) + 2.8, `jumps from ${speed.toFixed(1)} to ${step.toFixed(1)} deg`);
    speed = step; world = now;
    // The body turns 6.7 degrees a frame while the pose asks the neck for a sharp look the same way.
    if (i >= 1 && i < 12) body += .117;
    neck = i >= 1 ? 1.2 : 0;
  }
});

test('the neck eases a snapped head pose and leaves small movements alone', {skip}, async () => {
  const THREE = await import(modulePath);
  const {createNeckEase} = await import('./avatar_pivot.js');
  const chest = new THREE.Group(), head = new THREE.Group();
  chest.add(head);
  const ease = createNeckEase(THREE, head, chest);
  const frame = (angle) => {
    ease.restore();
    head.rotation.y = angle;
    ease.apply(DT, false);
    return head.rotation.y * 180 / Math.PI;
  };
  frame(0);
  assert.ok(Math.abs(frame(.02) - .02 * 180 / Math.PI) < 1e-6, 'a small movement passes untouched');
  let last = frame(.02);
  for (let i = 0; i < 30; i++) {
    const now = frame(1.2);
    assert.ok(now - last <= 8.1 && now >= last - 1e-9, `${now - last} deg in one frame`);
    last = now;
  }
  assert.ok(Math.abs(last - 1.2 * 180 / Math.PI) < .01, 'and arrives');
});

test('an autonomous turn from rest builds speed and brakes below 140 degrees per second', async () => {
  const {createHipTurn} = await import('./avatar_pivot.js');
  for (const onFeet of [true, false]) for (const fps of [20, 30, 60]) {
    const turn = createHipTurn();
    let gap = Math.PI, peak = 0;
    for (let i = 0; i < 2 * fps; i++) {
      const step = turn(gap, 1 / fps, onFeet, 1, true);
      const rate = Math.abs(step * fps);
      if (!i || gap < .05) assert.ok(rate < 1.3);
      peak = Math.max(peak, rate);
      gap -= step;
    }
    assert.ok(peak < 140 * Math.PI / 180 && Math.abs(gap) < .001);
  }
});
