// The same shoes and skeleton are used in the fitness and 180-step loops.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIMS, FITNESS, makePose, movePose, footU } from './avatar_exercise.js';
import { load } from '../tools/motion_fixture.mjs';

const sample = (id, cycle) => {
  const move = FITNESS.find(m => m.id === id);
  return movePose(makePose(), move, cycle * move.repTime);
};
const toeF = f => f.f + 19 * Math.cos(f.toe) - 6.3 * Math.sin(f.toe);
const near = (a, b, tol = .01) => assert.ok(Math.abs(a - b) < tol, a + ' should be near ' + b);

test('lunges pin the rear toe while rocking the heel, settle on two supports and alternate', () => {
  for (let i = 0; i < 2; i++) {
    const begin = sample('lunge', i);
    const bottom = sample('lunge', i + .5);
    for (let n = 1; n < 200; n++) {
      const q = sample('lunge', i + n / 200);
      const trail = q.feet[1 - i], lead = q.feet[i];
      near(toeF(trail), toeF(begin.feet[1 - i]));
      near(footU(trail.toe), trail.u);
      if (n >= 56 && n <= 144) {
        near(lead.f, bottom.feet[i].f);
        near(lead.u, DIMS.ankle);
      }
      if (n >= 94 && n <= 106) near(q.pu, bottom.pu);
    }
    // A real split stance (owner 12/21): the rear heel rides high on the toes and the
    // ankle stays behind the pinned toe tip.
    assert.ok(bottom.feet[1 - i].u - DIMS.ankle > 10, "rear heel up on the toes");
    assert.ok(bottom.feet[1 - i].f < toeF(begin.feet[1 - i]) - 4, "rear ankle behind the toe tip");
    assert.ok(bottom.feet[i].f - bottom.feet[1 - i].f > 65);
    assert.ok(sample('lunge', i + .14).shift * (2 * i - 1) > 3);
  }
});

test('jumping jack feet move apart only aloft, two short flights per second, knees absorb each landing', () => {
  let flights = 0, flightTime = 0;
  let last = sample('jacks', 0);
  for (let i = 1; i <= 1000; i++) {
    const q = sample('jacks', i / 1000);
    if (q.hop > .001) {
      if (last.hop <= .001) flights++;
      flightTime++;
    } else if (last.hop < .001) near(q.feet[0].s, last.feet[0].s);
    near(q.feet[0].u - DIMS.ankle, q.hop);
    near(q.feet[0].s, -q.feet[1].s);
    assert.ok(Math.abs(q.pu - last.pu) < .14);
    last = q;
  }
  assert.equal(flights, 2);
  assert.ok(flightTime >= 380 && flightTime <= 470);
  for (const t of [.14, .36, .64, .86]) {
    const u = dt => sample('jacks', t + dt).pu;
    const entry = (u(0) - u(-.001)) * 1000;
    const exit = (u(.001) - u(0)) * 1000;
    assert.ok(Math.abs(entry - exit) < 4);
    assert.ok(Math.abs(entry) > 95);
    if (t === .36 || t === .86) assert.ok(u(.13) < u(0) - 4);
  }
});

test('squat shifts back and settles, march puts weight onto the planted leg', () => {
  const s = sample('squat', .52);
  assert.ok(DIMS.hipF - s.pf > 12 && DIMS.hipU - s.pu > 28);
  near(s.pu, sample('squat', .55).pu);
  near(sample('squat', .99).pu, DIMS.hipU - .6);
  for (let i = 0; i < 2; i++) {
    const high = sample('march', i + .5);
    assert.ok(Math.abs(high.shift - high.feet[1 - i].s) < 7);
    near(high.feet[1 - i].u, DIMS.ankle);
    near(sample('march', i).shift, 0);
  }
});

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('rendered skeleton: front shin stays nearly vertical and stance toe stays planted on both sides', { skip }, async () => {
  const { avatar, bone, THREE } = await load();
  const v = name => bone(name).getWorldPosition(new THREE.Vector3());
  avatar.hide();
  for (let n = -40; n < 408; n++) {
    const pose = sample('lunge', Math.max(n, 0) / 204);
    avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 60, exercise: { pose }, time: (n + 40) / 60 });
    if (n < 0) continue;
    avatar.root.updateMatrixWorld(true);
    const front = n < 204 ? 'l' : 'r';
    const trail = front === 'l' ? 'r' : 'l';
    const f = pose.feet[n < 204 ? 1 : 0], foot = v('foot' + trail);
    near(toeF({ f: -foot.z, toe: f.toe }), DIMS.feetF + 19, .4);
    near(foot.y, footU(f.toe), .4);
    if (n % 204 !== 102) continue;
    const h = v('upperleg' + front), k = v('lowerleg' + front), a = v('foot' + front);
    near(h.sub(k).angleTo(a.clone().sub(k)) * 180 / Math.PI, 90, 5);
    assert.ok(Math.abs(k.z - a.z) < 4);
    assert.ok(v('lowerleg' + trail).y < 24);
  }
});

test('a passing dog can catch a glance without twisting the neck or dislodging a push-up hand', { skip }, async () => {
  const { avatar, bone, THREE } = await load();
  const head = bone('head'), hands = ['palml','palmr'].map(name => bone(name));
  const rotation = () => head.getWorldQuaternion(new THREE.Quaternion());
  const position = hand => hand.getWorldPosition(new THREE.Vector3());
  for (const move of ['idle','squat','pushup','lunge']) {
    avatar.hide();
    const exercise = move === 'idle' ? null : { pose: sample(move, .5) };
    let reference, last, palms, delta = 0;
    for (let n = 0; n < 280; n++) {
      const dogs = n < 100 ? [] : [{ x: n < 190 ? 98 : -98, y: 10 }];
      avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 60, time: n / 60, exercise, dogs });
      if (n < 99) continue;
      avatar.root.updateMatrixWorld(true);
      const q = rotation();
      if (!reference) { reference = last = q; palms = hands.map(position); }
      delta = Math.max(delta, q.angleTo(reference));
      if (exercise) assert.ok(q.angleTo(last) < Math.PI / 90, move + ' head snap');
      if (move === 'squat') {
        const neck = position(bone('neck'));
        const spine = neck.clone().sub(position(bone('torso')));
        assert.ok(position(head).sub(neck).angleTo(spine) < .20, 'look with the eyes without craning the neck');
      }
      if (move === 'pushup') hands.forEach((h, i) => assert.ok(position(h).distanceTo(palms[i]) < .4, 'hand moved'));
      last = q;
    }
    if (exercise) assert.ok(delta < Math.PI / 30, move + ' head turn');
    else assert.ok(delta > .5, 'attention to dogs should return at rest');
  }
});
