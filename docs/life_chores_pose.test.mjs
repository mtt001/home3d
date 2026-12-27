// The chores as they are drawn: the bones and the cloth, not the targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { houseStation } from './life_house.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M, () => M.furniture);
const DT = 1 / 30;

// Plays one chore stop by stop, standing where each stop puts him; `see` gets every frame.
export async function play(id, see) {
  const { avatar, bone, THREE: T } = await load();
  const station = houseStation(id, M.furniture, nav, { x: 700, y: 300 });
  const life = { ...station, id, choreography: true };
  for (const [leg, stop] of station.stops.entries()) {
    const frame = { visible: true, dt: DT, x: stop.end.x, z: stop.end.y, yaw: stop.yaw };
    const next = station.stops[leg + 1]?.at ?? station.lasts;
    life.leg = leg;
    life.t = stop.at;
    life.weight = 1;
    avatar.update({ ...frame, life });
    await new Promise((r) => setTimeout(r, 30));   // the chore code is fetched the first time
    for (let f = 0; f * DT < next - stop.at; f++) {
      life.t = stop.at + f * DT;
      avatar.update({ ...frame, life });
      avatar.root.parent.updateMatrixWorld(true);
      see({ T, avatar, bone, stop, t: f * DT, scene: avatar.root.parent });
    }
  }
  return station;
}

// How he stands, from the bones: trunk forward (degrees), knees bent, feet, and the palms' faces.
export function body({ T, avatar, bone, stop }) {
  const at = (name) => bone(name).getWorldPosition(new T.Vector3());
  const ahead = new T.Vector3(Math.sin(stop.yaw), 0, -Math.cos(stop.yaw));
  const trunk = at('neck').sub(at('upperlegl').add(at('upperlegr')).multiplyScalar(0.5));
  const knee = (s) => 180 - at('upperleg' + s).sub(at('lowerleg' + s)).angleTo(at('foot' + s).sub(at('lowerleg' + s))) * 180 / Math.PI;
  const palm = (s) => bone('palm' + s).getWorldPosition(new T.Vector3())
    .add(new T.Vector3(0, 5, -2.2).applyQuaternion(bone('palm' + s).getWorldQuaternion(new T.Quaternion())));
  return {
    lean: Math.atan2(trunk.dot(ahead), trunk.y) * 180 / Math.PI,
    knees: [knee('l'), knee('r')],
    feet: [at('footl'), at('footr')],
    half: at('footl').sub(at('footr')).dot(ahead),
    palms: [palm('l'), palm('r')],
    hands: [at('palml'), at('palmr')],
    head: at('head'), ahead,
  };
}

// Distance from a point to the nearest point of a mesh's surface.
export function gap(T, mesh, point) {
  const p = mesh.geometry.attributes.position, index = mesh.geometry.index.array;
  const tri = new T.Triangle(), near = new T.Vector3(), local = mesh.worldToLocal(point.clone());
  let best = Infinity;
  for (let i = 0; i < index.length; i += 3) {
    tri.a.fromBufferAttribute(p, index[i]);
    tri.b.fromBufferAttribute(p, index[i + 1]);
    tri.c.fromBufferAttribute(p, index[i + 2]);
    best = Math.min(best, tri.closestPointToPoint(local, near).distanceTo(local));
  }
  return best;
}

test('making the bed: down to the quilt, both palms on it, a foot forward', { skip }, async () => {
  const rows = [];
  await play('bed', (frame) => {
    const { stop, t, scene, T } = frame;
    if (Math.round(t * 30) % 3) return;
    const b = body(frame), quilt = scene.getObjectByName('house-quilt');
    rows.push({ kind: stop.kind, t, ...b, gap: Math.max(...b.palms.map((p) => gap(T, quilt, p))) });
  });
  const during = (kind, a, z) => rows.filter((r) => r.kind === kind && r.t >= a && r.t <= z);
  const report = (list) => list.map((r) => `${r.kind} ${r.t.toFixed(1)} lean ${r.lean.toFixed(0)} knees ${r.knees.map((k) => k.toFixed(0))} ` +
    `step ${r.half.toFixed(0)} gap ${r.gap.toFixed(1)} hands ${r.hands.map((h) => h.y.toFixed(0))}`).join('\n');
  if (process.env.CHORE_REPORT) console.log(report(rows.filter((r) => Math.round(r.t * 10) % 5 === 0)));
  for (const [kind, a, z] of [['shake', 1, 8.6], ['smooth', 1, 6.8]]) {
    for (const r of during(kind, a, z)) {
      assert.ok(r.lean >= 25 && r.lean <= 48, report([r]));
      assert.ok(Math.abs(r.half) >= 12, 'one foot ahead: ' + report([r]));
      assert.ok(r.gap < 2, 'palms on the cloth: ' + report([r]));
    }
  }
});
