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
    hips: (at('upperlegl').y + at('upperlegr').y) / 2,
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

async function wash(id) {
  const rows = [];
  const { THREE: T } = await load();
  await play(id, (frame) => {
    const { stop, t, scene, bone } = frame;
    const b = body(frame), group = scene.getObjectByName('house-' + id);
    if (!group) return;
    const mid = b.hands[0].clone().add(b.hands[1]).multiplyScalar(0.5);
    const piece = (n) => {
      const g = group.getObjectByName('wash-' + n);
      return g.visible ? g.getWorldPosition(new T.Vector3()) : null;
    };
    rows.push({ stop, kind: stop.kind, n: stop.n, t, hands: b.hands, mid, head: b.head, ahead: b.ahead, pieces: [0, 1, 2].map(piece),
      elbow: bone('lowerarml').getWorldPosition(new T.Vector3()),
      // The cloth itself: its origin sits at the hanger, off the arm.
      cloth: id === 'takein' ? [0, 1, 2].map((n) => {
        const g = group.getObjectByName('wash-' + n), mesh = g.children[0].children[1];
        if (!g.visible) return null;
        g.updateWorldMatrix(true, true);
        const a = mesh.geometry.attributes.position, out = [];
        for (let i = 0; i < a.count; i += 3) out.push(new T.Vector3().fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld));
        return out;
      }) : null });
  });
  return { rows };
}

test('hanging the wash: the next shirt is in both hands before he moves on, and comes with him', { skip }, async () => {
  const { rows } = await wash('laundry');
  // The end of one stop is what he carries to the next.
  const leaving = rows.filter((r) => r.kind === 'hang' && (r.n < 2 && r.t > 5.5 || r.n > 0 && r.t < 0.9));
  assert.ok(leaving.length > 40, 'seen');
  for (const r of leaving) {
    const n = r.t > 5.5 ? r.n + 1 : r.n, top = r.pieces[n];
    assert.ok(top && top.distanceTo(r.mid) < 14, `piece ${n} at ${r.n}/${r.t.toFixed(1)} is not in his hands`);
    assert.ok(Math.abs(r.hands[0].distanceTo(r.hands[1]) - 30) < 8, `by the shoulders ${r.n}/${r.t.toFixed(2)} ${r.hands[0].distanceTo(r.hands[1]).toFixed(0)}`);
    assert.ok(top.y < r.head.y - 12, 'face free');
    assert.ok(r.mid.y > 108, 'at chest height');
  }
});

// A guard: the film that showed them hanging had stepped faster than the chore code could be fetched.
test('hanging and taking in: never long with both arms hanging', { skip }, async () => {
  for (const id of ['laundry', 'takein']) {
    const { rows } = await wash(id);
    let idle = 0, worst = 0;
    for (const r of rows) {
      idle = r.hands.every((h) => h.y < 95) && r.kind !== 'load' && r.kind !== 'fold' ? idle + DT : 0;
      worst = Math.max(worst, idle);
    }
    assert.ok(worst <= 1, `${id}: ${worst.toFixed(1)} s`);
  }
});

test('taking in: what he has taken down lies over his left forearm', { skip }, async () => {
  const { rows } = await wash('takein');
  const carrying = rows.filter((r) => r.kind === 'unpeg' && r.n > 0 && r.t > 0.5 && r.t < 2.5);
  assert.ok(carrying.length);
  for (const r of carrying) {
    const arm = r.hands[0].clone().sub(r.elbow), long = arm.lengthSq();
    const away = r.cloth[0].map((p) => {
      const at = Math.max(0, Math.min(1, p.clone().sub(r.elbow).dot(arm) / long));
      return p.distanceTo(r.elbow.clone().addScaledVector(arm, at));
    });
    const mean = away.reduce((x, y) => x + y) / away.length;
    assert.ok(Math.min(...away) < 9 && mean < 16, `${r.n} ${r.t.toFixed(1)}: nearest ${Math.min(...away).toFixed(1)}, on average ${mean.toFixed(1)} cm off his arm`);
    if (process.env.SHOW) console.log(r.n, r.t.toFixed(1), Math.min(...away).toFixed(1), mean.toFixed(1));
  }
});

test('vacuuming: a foot steps with the push while the other shoe stays put', { skip }, async () => {
  const rows = [];
  let solePoints;
  const soleY = (frame, side) => {
    const { avatar, bone, T } = frame;
    const mesh = avatar.root.getObjectByName('outfit-baked');
    if (!solePoints) solePoints = ['l', 'r'].map(s => {
      const foot = bone('foot' + s);
      const part = mesh.userData.parts.find(p => p.name === 'outfit-sneaker-sole-' + s);
      const inverse = mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
      return Array.from({ length: part.vertexCount }, (_, j) => new T.Vector3()
        .fromBufferAttribute(mesh.geometry.attributes.position, part.vertexStart + j)
        .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
    });
    const foot = bone('foot' + side);
    foot.updateWorldMatrix(true, false);
    return Math.min(...solePoints[side === 'l' ? 0 : 1].map(p => p.clone().applyMatrix4(foot.matrixWorld).y));
  };
  const { avatar, bone, THREE } = await load();
  for (let i = 0; i < 60; i++) avatar.update({ visible: true, dt: DT, x: 0, z: 0, yaw: 0, life: null });
  const standing = (bone('upperlegl').getWorldPosition(new THREE.Vector3()).y +
    bone('upperlegr').getWorldPosition(new THREE.Vector3()).y) / 2;
  await play('vacuum', (frame) => {
    const { stop, t, scene, T } = frame;
    if (stop.kind !== 'sweep' || t < 1.6 || t > 6.4) return;
    const b = body(frame), group = scene.getObjectByName('house-vacuum');
    const at = (name) => group.getObjectByName(name).getWorldPosition(new T.Vector3());
    rows.push({ at: stop.at, lean: b.lean, knees: b.knees, half: b.half, hips: b.hips, feet: b.feet, ahead: b.ahead, sole: soleY(frame, 'r'), hand: b.hands[1], grip: at('vacuum-grip'), head: at('vacuum-head') });
  });
  for (const at of new Set(rows.map((r) => r.at))) {
    const list = rows.filter((r) => r.at === at);
    const along = (i) => list.map((r) => r.feet[i].dot(r.ahead));
    const range = (values) => Math.max(...values) - Math.min(...values);
    const step = range(along(0)), stay = Math.hypot(range(list.map((r) => r.feet[1].x)), range(list.map((r) => r.feet[1].z)));
    assert.ok(step >= 20 && step <= 28, `the step: ${step.toFixed(1)} cm`);
    // Upright, not a half squat: hips near standing height, the back leg long, the front knee a little bent.
    if (process.env.CHORE_REPORT) {
      const worst = list.reduce((a,b) => Math.max(...a.knees) > Math.max(...b.knees) ? a : b);
      console.log('vacuum maximum knee', worst.knees, 'lean', worst.lean, 'hips', standing - worst.hips);
    }
    for (const r of list) {
      const how = `lean ${r.lean.toFixed(0)} knees ${r.knees.map(Math.round)} hips ${(standing - r.hips).toFixed(1)} step ${r.half.toFixed(0)}`;
      assert.ok(standing - r.hips <= 6, how);
      assert.ok(r.lean >= 6 && r.lean <= 18, how);
      assert.ok(r.knees[1] <= 25 && r.knees[0] <= 25, how);
    }
    assert.ok(stay < 1, `the other shoe slid ${stay.toFixed(1)} cm`);
    assert.ok(Math.max(...list.map(r => r.sole)) < 1, `support sole height ${Math.max(...list.map(r => r.sole)).toFixed(2)}`);
    assert.ok(Math.max(...list.map((r) => r.hand.distanceTo(r.grip))) < 9, 'right hand on the handle');
    assert.ok(range(list.map((r) => r.head.y)) < 1, 'the brush on the floor');
  }
});

test('the raised laundry stays ahead of the face while both hands hold it', { skip }, async () => {
  const { rows } = await wash('laundry');
  const lifted = rows.filter(r => r.kind === 'hang' && r.t >= 2.25 && r.t <= 2.4 && r.pieces[r.n]);
  assert.ok(lifted.length >= 6, 'lift sampled');
  for (const r of lifted) {
    const forward = r.pieces[r.n].clone().sub(r.head).dot(r.ahead);
    assert.ok(r.pieces[r.n].y < r.head.y + 2, 'hanger below face at lift: '+(r.pieces[r.n].y-r.head.y).toFixed(1));
    assert.ok(forward > 22, 'hanger clears face at lift: ' + forward.toFixed(1));
    assert.ok(r.hands.every(h => h.distanceTo(r.pieces[r.n]) < 25), 'hands remain on hanger');
  }
});
