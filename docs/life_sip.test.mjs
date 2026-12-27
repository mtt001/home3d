import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('real lower lip stays at the rim while both hands support a level drink', { skip }, async () => {
  const { avatar, bone, THREE: T } = await load();
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const lip = mesh.userData.parts.find((p) => p.name === 'outfit-lip');
  const pads = mesh.userData.parts.filter((p) =>
    /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-[lr]/.test(p.name),
  );
  assert.ok(pads.length > 10);
  let clearance = Infinity;
  const box = new T.Box3(),
    v = new T.Vector3();
  let peak = 0,
    grip = 0,
    brace = 0,
    speed = 0,
    last;
  for (let i = 0; i <= 520; i++) {
    const t = i / 60;
    avatar.update({
      x: 40,
      z: 85,
      yaw: 1.4,
      visible: true,
      dt: 1 / 60,
      life: { id: 'coffee', weight: 1, choreography: true, t },
    });
    const cup = avatar.root.getObjectByName('life-R');
    const rim = cup.localToWorld(new T.Vector3(-7, 5, 4.8));
    if (t > 1.6) speed = Math.max(speed, last.distanceTo(rim));
    last = rim;
    if (t > 1.6)
      grip = Math.max(grip, cup.getWorldPosition(v).distanceTo(bone('palmr').getWorldPosition(new T.Vector3())));
    if (t >= 1 && i % 3 === 0) {
      for (const pad of pads) {
        for (let j = 0; j < pad.vertexCount; j++) {
          cup.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(pad.vertexStart + j, v)));
          const gap = Math.hypot(v.x + 7, v.z) - (4.4 + 0.08 * v.y);
          clearance = Math.min(clearance, Math.max(gap, Math.abs(v.y) - 5));
          assert.ok(v.y < 5 || Math.hypot(v.x + 7, v.z) > 4.22, 'fingers above drink');
        }
      }
    }
    if (t < 2.9 || t > 4.2) continue;
    box.makeEmpty();
    for (let j = 0; j < lip.vertexCount; j++)
      box.expandByPoint(mesh.localToWorld(mesh.getVertexPosition(lip.vertexStart + j, v)));
    peak = Math.max(peak, box.getCenter(v).distanceTo(rim));
    const under = cup.localToWorld(new T.Vector3(-10, -11, 1.5));
    brace = Math.max(brace, under.distanceTo(bone('palml').getWorldPosition(v)));
    assert.ok(rim.y - bone('palml').getWorldPosition(v).y > 10, 'support hand must stay below the face');
    const surface = cup.getObjectByName('life-coffee-surface');
    const front = surface.localToWorld(new T.Vector3(0, -4.23, 0));
    const back = surface.localToWorld(new T.Vector3(0, 4.23, 0));
    assert.ok(Math.abs(front.y - back.y) < 0.001);
    assert.ok(cup.worldToLocal(front).y <= 5);
    if (i === 214) assert.ok(cup.rotation.x > 0.4);
  }
  assert.ok(clearance >= -0.001, 'hand clearance cm ' + clearance);
  assert.ok(peak < 0.1);
  assert.ok(grip < 0.1);
  assert.ok(brace < 0.5);
  assert.ok(speed < 1.6);
});
