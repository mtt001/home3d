import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const CM = 1 / 35.17;   // torso units

test('the day pack: straps lie on the shirt through walking, bending and stairs, and the arms miss them', { skip }, async t => {
  const { avatar, THREE, bone } = await load();
  avatar.hide(); t.after(() => avatar.hide());
  const outfit = avatar.root.getObjectByName('outfit-baked'), pack = avatar.root.getObjectByName('hike-pack');
  assert.ok(pack.isSkinnedMesh && pack.geometry.index.count / 3 < 3000, `pack triangles ${pack.geometry.index.count / 3}`);
  const torso = bone('torso'), index = outfit.geometry.index;
  const cloth = outfit.userData.parts.filter(p => /smooth-shirt-torso|continuous-sleeve/.test(p.name));
  const triangles = [];
  for (const p of cloth) for (let i = p.indexStart; i < p.indexStart + p.indexCount; i += 3)
    triangles.push([0, 1, 2].map(k => index.getX(i + k)));
  const under = pack.geometry.userData.straps.flatMap(({ start, steps }) =>
    Array.from({ length: steps + 1 }, (_, i) => [start + i * 4, start + i * 4 + 1]).flat());
  const tri = new THREE.Triangle(), near = new THREE.Vector3(), out = new THREE.Vector3(), point = new THREE.Vector3();
  const measure = label => {
    avatar.root.updateMatrixWorld(true); outfit.skeleton.update();
    const posed = new Map(), at = v => posed.get(v) || posed.set(v, outfit.getVertexPosition(v, new THREE.Vector3())).get(v);
    const faces = triangles.map(ids => { const [a, b, c] = ids.map(at); return { a, b, c, x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3 }; });
    let gap = 0, sunk = 0;
    for (const v of under) {
      pack.getVertexPosition(v, point);
      let best = Infinity, depth = 0;
      for (const f of faces) {
        if ((f.x - point.x) ** 2 + (f.y - point.y) ** 2 + (f.z - point.z) ** 2 > .09) continue;
        tri.set(f.a, f.b, f.c).closestPointToPoint(point, near);
        const d = near.distanceTo(point);
        if (d < best) { best = d; tri.getNormal(out); depth = out.dot(near.sub(point)); }
      }
      gap = Math.max(gap, best === Infinity ? 1 : best);
      sunk = Math.max(sunk, Math.min(depth, best));
    }
    // The arm as a capsule from the elbow to the wrist: no strap inside it.
    let arm = Infinity;
    for (const s of ['l', 'r']) {
      const line = new THREE.Line3(torso.worldToLocal(bone('lowerarm' + s).getWorldPosition(new THREE.Vector3())),
        torso.worldToLocal(bone('palm' + s).getWorldPosition(new THREE.Vector3())));
      for (const v of under) { pack.getVertexPosition(v, point); arm = Math.min(arm, line.closestPointToPoint(point, true, near).distanceTo(point)); }
    }
    t.diagnostic(`${label}: gap ${(gap / CM).toFixed(2)} cm, sunk ${(sunk / CM).toFixed(2)} cm, forearm ${(arm / CM).toFixed(1)} cm`);
    return { gap, sunk, arm };
  };
  const worst = { gap: 0, sunk: 0, arm: Infinity };
  const note = m => { worst.gap = Math.max(worst.gap, m.gap); worst.sunk = Math.max(worst.sunk, m.sunk); worst.arm = Math.min(worst.arm, m.arm); };
  let time = 0;
  const run = (frames, more) => { for (let i = 0; i < frames; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 30, time: time += 1 / 30, ...more(i) }); };
  run(30, () => ({})); note(measure('standing'));
  for (let step = 1; step <= 8; step++) { run(6, i => { const d = ((step - 1) * 6 + i) * 3; return { walking: true, walkDistance: d, z: -d }; }); note(measure('walking ' + step)); }
  avatar.hide(); run(60, i => ({ walking: true, walkDistance: i * 2, z: -i * 2, stairAt: () => 2 })); note(measure('stairs'));
  avatar.hide(); run(90, () => ({ play: { phase: 'pet', age: 2, bend: 1, weight: 1, hand: 1, target: { x: 6, y: 40, z: -48 }, normal: { x: 0, y: 1, z: 0 }, reaches: [] }, dogs: [{ x: 6, y: -48, id: 'a' }] }));
  note(measure('petting'));
  assert.ok(worst.gap < 1 * CM, `a strap stands ${(worst.gap / CM).toFixed(1)} cm off the shirt`);
  assert.ok(worst.sunk < .5 * CM, `a strap sinks ${(worst.sunk / CM).toFixed(1)} cm into the shirt`);
  assert.ok(worst.arm > 3 * CM, `a forearm cuts a strap (${(worst.arm / CM).toFixed(1)} cm from its axis)`);
});
