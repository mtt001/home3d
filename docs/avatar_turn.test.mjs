// Head and body turn at a person's pace, however suddenly the heading or the pose asks for it.
import test from 'node:test';
import assert from 'node:assert/strict';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE';
const DT = 1/30, BODY = 6.8, NECK = 8.2;   // degrees a frame: about 200 and 240 degrees a second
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
