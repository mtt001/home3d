import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { reclineAmount } from './life_rest.js';

test('sleep and morning share the same supported pose until the roll reverses', () => {
  const amount = (id, t, weight = 1) => reclineAmount({ id, t, weight });
  assert.equal(amount('sleep', 2.5), 0);
  assert.equal(amount('sleep', 8), amount('wake', 0));
  assert.equal(amount('wake', 0.7), 1);
  assert.equal(amount('wake', 4), 0);
  assert.equal(amount('sleep', 8, 0.5), 0.5);
});

test(
  '4C side sleeper keeps both ankles attached, settles on the pillow and wakes without a jump',
  { skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const { seat } = station('sleep', m.furniture, nav, nav.spawn());
    const { avatar, bone, THREE: T } = await load();
    const { root } = avatar;
    const frame = (life) =>
      avatar.update({
        visible: true,
        dt: 1 / 60,
        x: seat.x,
        z: seat.y,
        yaw: seat.yaw,
        seated: !!life,
        seatOffset: seat.seatOffset,
        life,
      });
    const joint = (name) => root.worldToLocal(bone(name).getWorldPosition(new T.Vector3()));
    const outfit = root.getObjectByName('outfit-baked');
    const soles = outfit.userData.parts.filter((p) => p.name.startsWith('outfit-sneaker-sole-'));
    assert.equal(soles.length, 2);
    const support = outfit.userData.parts.filter((p) =>
      /^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-l/.test(p.name),
    );
    const sample = new T.Vector3();
    const names = [
      'head',
      'palml',
      'palmr',
      'lowerlegl',
      'lowerlegr',
      'footl',
      'footr',
      'fseg-l-1-c',
      'fseg-r-1-c',
      'lowerarmr',
      'lowerarml',
    ];
    let last,
      lengths,
      step = 0,
      drift = 0,
      seam = 0;
    for (const id of ['sleep', 'wake']) {
      for (let i = 0; i <= 360; i++) {
        const t = i / 60;
        frame({ id, t, weight: 1 });
        if (id === 'sleep' && t < 0.9) continue;
        const now = names.map(joint);
        if (id === 'wake') {
          const mask = root.getObjectByName('life-sleep-mask');
          if (t === 0) assert.ok(mask.visible);
          if (t >= 1.05) assert.equal(mask.visible, false);
          if (t >= 2.15 && t <= 3.6) {
            let lowest = Infinity;
            for (const { vertexStart, vertexCount } of support) {
              for (let j = 0; j < vertexCount; j++) {
                outfit.localToWorld(outfit.getVertexPosition(vertexStart + j, sample));
                lowest = Math.min(lowest, sample.y);
              }
            }
            assert.ok(Math.abs(lowest - seat.height) < 0.7, JSON.stringify({ lowest, t }));
          }
          if (t === 3.6) {
            for (const foot of now.slice(5, 7)) assert.ok(foot.y + root.position.y < 6);
            assert.ok(now[0].x < -35, 'feet planted before the final push');
          }
          if (t === 1.65) assert.ok(joint('upperarml').y + root.position.y < 58);
        }
        // The daybed extends behind the seated origin. The ankle must be
        // above the cushion before it sweeps back across the leading edge.
        for (const foot of now.slice(5, 7)) {
          if (foot.z > 3) assert.ok(foot.y + root.position.y > seat.height + 6, JSON.stringify({ id, t, foot }));
        }
        assert.ok(now[5].distanceTo(now[6]) > 13);
        for (const { vertexStart, vertexCount } of soles) {
          for (let j = 0; j < vertexCount; j++) {
            outfit.localToWorld(outfit.getVertexPosition(vertexStart + j, sample));
            const height = sample.y;
            if (root.worldToLocal(sample).z > 3)
              assert.ok(height >= seat.height, JSON.stringify({ id, t, height }));
          }
        }
        const spans = [now[3].distanceTo(now[5]), now[4].distanceTo(now[6])];
        lengths ??= spans;
        drift = Math.max(drift, ...spans.map((n, j) => Math.abs(n - lengths[j])));
        if (last) {
          const delta = Math.max(...now.map((p, j) => p.distanceTo(last[j])));
          step = Math.max(step, delta);
          if (i === 0) seam = delta;
        }
        last = now;
        if (id === 'sleep' && i === 360) {
          const pillow = root.getObjectByName('life-rest-pillow');
          assert.equal(pillow.morphTargetInfluences[0], 1);
          // Sample the lowest skin vertex at the temple against the actual
          // compressed pillow, not the unmodified geometry bounding box.
          const skin = root.getObjectByName('Cylinder002');
          const v = new T.Vector3(),
            temple = new T.Vector3(0, Infinity, 0);
          for (let j = 0; j < skin.geometry.attributes.position.count; j++) {
            root.worldToLocal(skin.localToWorld(skin.getVertexPosition(j, v)));
            if (v.x < -58 && v.z > 43 && v.z < 77 && v.y < temple.y) temple.copy(v);
          }
          const origin = root.localToWorld(temple).add(new T.Vector3(0, 20, 0));
          const hit = new T.Raycaster(origin, new T.Vector3(0, -1, 0)).intersectObject(pillow, false)[0];
          assert.ok(hit && Math.abs(hit.distance - 20) < 0.8, hit?.distance);
          const local = pillow.worldToLocal(root.localToWorld(now[0].clone()));
          assert.ok(Math.abs(local.x) < 15 && Math.abs(local.z) < 15);
          assert.ok(now[1].x < -40 && now[2].x < -22);
          assert.ok(now[5].x - now[6].x > 5 && now[3].x - now[4].x > 5);
        }
      }
    }

    assert.ok(drift < 0.2);
    assert.ok(step < 2.5);
    assert.ok(seam < 0.3);
    for (let i = 0; i < 120; i++) frame({ id: 'sleep', t: 6, weight: 1 });
    for (let i = 0; i < 120; i++) frame(null);
    for (const side of ['l', 'r']) {
      assert.ok(Math.abs(joint('foot' + side).x) < 24);
      assert.ok(Math.abs(joint('foot' + side).z) < 25);
    }
    assert.equal(root.getObjectByName('life-rest-pillow').parent.parent.visible, false);
  },
);
test('lifeRest=off retains the previous routine', async () => {
  const location = globalThis.location;
  try {
    globalThis.location = { search: '?lifeRest=off' };
    const classic = await import('./life_rest.js?classic');
    assert.equal(classic.sideRest, false);
  } finally {
    if (location === undefined) delete globalThis.location;
    else globalThis.location = location;
  }
});
test(
  'the left wrist is never folded on the way into bed',
  { skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const { seat } = station('sleep', m.furniture, nav, nav.spawn());
    const { avatar, bone, THREE: T } = await load();
    let worst = 0, at = 0;
    for (let i = 1; i <= 270; i++) {
      avatar.update({ visible: true, dt: 1 / 30, x: seat.x, z: seat.y, yaw: seat.yaw, seated: true,
        seatOffset: seat.seatOffset, life: { id: 'sleep', t: i / 30, weight: Math.min(1, i / 19) } });
      if (i < 30) continue; // the arm is still coming off his lap
      const hand = new T.Vector3(0, 1, 0).applyQuaternion(bone('palml').getWorldQuaternion(new T.Quaternion()));
      const forearm = bone('palml').getWorldPosition(new T.Vector3())
        .sub(bone('lowerarml').getWorldPosition(new T.Vector3()));
      const bend = (hand.angleTo(forearm) * 180) / Math.PI;
      if (bend > worst) (worst = bend), (at = i / 30);
    }
    assert.ok(worst < 60, `wrist bend ${worst} at ${at}`);
  },
);
test(
  'asleep, no hand or foot reaches past the daybed',
  { skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) },
  async () => {
    const m = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const nav = createNav(m, () => m.furniture);
    const { seat } = station('sleep', m.furniture, nav, nav.spawn());
    const bed = m.furniture.find((f) => f.id === '客廳-2');
    const { avatar, bone, THREE: T } = await load();
    for (let i = 1; i <= 240; i++)
      avatar.update({ visible: true, dt: 1 / 30, x: seat.x, z: seat.y, yaw: seat.yaw, seated: true,
        seatOffset: seat.seatOffset, life: { id: 'sleep', t: i / 30, weight: 1 } });
    for (const side of ['l', 'r'])
      for (const name of ['palm' + side, `fseg-${side}-1-c`, 'foot' + side]) {
        const p = bone(name).getWorldPosition(new T.Vector3());
        assert.ok(Math.abs(p.x - bed.x) < bed.w / 2 - 4 && Math.abs(p.z - bed.y) < bed.d / 2 - 4,
          `${name} ${(p.x - bed.x).toFixed(1)} ${(p.z - bed.y).toFixed(1)}`);
      }
  },
);
