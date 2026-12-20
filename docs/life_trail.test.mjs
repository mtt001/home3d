import test from 'node:test';
import assert from 'node:assert/strict';
import { walkTrail } from './life_trail.js';
import { deskBreak } from './life_desk_pause.js';

const three = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
test(
  'walk illustration stays above the caption and advances during the desk greeting',
  { skip: !three },
  async () => {
    const T = await import(three);
    const page = new T.Group();
    const update = walkTrail(T, page);
    const mesh = page.getObjectByName('life-trail');
    const matrix = new T.Matrix4();
    const pause = deskBreak();
    const dog = { id: '狗-2', activity: 'desk', x: 78, y: 20, state: 'down' };
    let changed = 0,
      count;
    for (let i = 0; i <= 1200; i++) {
      const pose = pause(
        { id: 'desk', t: i / 60, seat: { panel: {} }, yaw: 0, choreography: true },
        [dog],
        0,
        0,
      );
      const old = mesh.instanceMatrix.version;
      update(pose.trailTime ?? pose.t);
      if (pose.pause && old !== mesh.instanceMatrix.version) changed++;
      if (i % 2) continue;
      count ??= mesh.count;
      assert.ok(count > 0 && count <= mesh.instanceMatrix.count && mesh.count === count);
      for (let j = 0; j < count; j++) {
        mesh.getMatrixAt(j, matrix);
        const m = matrix.elements;
        const h = Math.hypot(m[1], m[5]);
        assert.ok(Math.abs(m[12]) + Math.hypot(m[0], m[4]) <= 27);
        assert.ok(m[13] - h >= -4 && m[13] + h <= 15 && m[14] < -0.1);
      }
    }
    assert.ok(changed > 170 && changed <= 181);
    update(4.25);
    const sample = mesh.instanceMatrix.array.slice();
    update(4.55);
    assert.notDeepEqual(mesh.instanceMatrix.array, sample);
    update(4.25);
    assert.deepEqual(mesh.instanceMatrix.array, sample);
    console.log({ count, changed });
  },
);
