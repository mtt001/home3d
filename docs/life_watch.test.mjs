import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeDogBrain } from './dog_brain.js';
import { createNav } from './fpv_nav.js';
import { station } from './owner_life.js';
import { watchTogether, returnLook } from './life_watch.js';

const load = () => JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('4C timed TV: wait for the hand, follow one click, lie down and curl without leaving the cushion', () => {
  for (const hz of [10, 20, 60]) {
    const model = load();
    const nav = createNav(model, () => model.furniture);
    const tv = station('tv', model.furniture, nav, nav.spawn());
    const owner = { ...tv.seat, id: 'tv', itemId: tv.itemId, yaw: tv.yaw };
    const brain = makeDogBrain(model, model.furniture);
    brain.setLivingRoom({ life: true, needs: true, dogLife: true, dogPair: true, tv: true, hour: 20,
      owner, ownerActivity: owner, seatItemId: owner.itemId });
    let seat, previous, asleep = false, watched = false, floor = false, down = false, hand = false;
    for (let i = 0; i < hz * 42; i++) {
      owner.t = i / hz;
      for (const p of brain.update(1 / hz)) {
        if (p.activity === 'tvSide' && p.focus?.height > 100 && !p.speed) floor = true;
        if (p.sofa === 'sleep' && seat && p.id === seat.id) asleep = true;
        if (p.sofa !== 'perch' || !p.focus) continue;
        assert.ok(!asleep);
        seat ??= { ...p };
        assert.ok(distance(seat, p) < 0.01 && distance(p, owner) >= 54);
        if (previous) assert.ok(distance(p.focus, previous) < 460 / hz);
        previous = p.focus;
        if (distance(p.focus, { x: owner.x - 40, y: owner.y }) < 1) hand = true;
        if (distance(p.focus, { x: 621.2, y: 249.8 }) < 1 && p.state === 'sit') watched = true;
        if (watched && p.state === 'down') down = true;
      }
    }
    console.log({ hz, hand, watched, down, asleep, floor });
    assert.ok(hand && watched && down && asleep && floor);
  }
});

test('manual TV, disabled screen, other seats and previously sleeping dogs keep their original pose', () => {
  const wall = load().openings.find(o => o.type === 'tvwall');
  const apply = watchTogether(wall);
  const owner = { id: 'tv', itemId: '客廳-2', x: 867, y: 176, yaw: -Math.PI / 2, t: 4 };
  const room = { needs: true, tv: true, ownerActivity: owner };
  const pose = { sofa: 'sleep', state: 'down' };
  const visit = { itemId: owner.itemId, age: 0 };
  for (const change of [{ tv: false }, { needs: false }, { busy: true },
    { ownerActivity: { ...owner, t: undefined } }, { ownerActivity: { ...owner, id: 'read' } }]) {
    const sleeping = { ...visit };
    apply({ ...room, ...change }, pose, sleeping);
    apply(room, pose, sleeping);
    assert.deepEqual(pose, { sofa: 'sleep', state: 'down' });
  }
  for (const change of [{ age: 2 }, { chair: true }, { itemId: '客廳-1' }]) {
    apply(room, pose, { ...visit, ...change });
    assert.equal(pose.sofa, 'sleep');
  }
  watchTogether({})(room, pose, visit);
  assert.equal(pose.sofa, 'sleep');
});

test('floor dog waits for a click after settling and responds only once without moving the navigation goal', () => {
  const apply = watchTogether(load().openings.find(o => o.type === 'tvwall'));
  const focus = { x: 867, y: 176, height: 24 };
  const owner = { ...focus, yaw: -Math.PI / 2, id: 'tv' };
  const room = { ownerActivity: owner, tv: true, needs: true };
  for (const t of [6.7, 14, 15.3, 16.7, 19, 26.7]) {
    owner.t = t;
    const pose = { activity: 'tvSide', focus, state: 'down', speed: 0, excitement: 0, actionTime: t - 6 };
    apply(room, pose);
    assert.equal(pose.state, t === 16.7 ? 'sit' : 'down');
    assert.equal(focus.height, 24);
    assert.equal(pose.focus.height, t === 16.7 ? 113 : 24);
  }
});

test('return look requires a nearby dog looking up and releases on recall or departure', () => {
  const life = { id: 'tv', seat: {}, choreography: true, t: 7 };
  const dog = { x: 800, y: 280, heading: -1.146, state: 'sit', activity: 'tvSide', focus: { height: 113 } };
  const focus = returnLook();
  for (const change of [{ state: 'down' }, { speed: 8 }, { airborne: true }, { activity: 'desk' },
    { x: 450 }, { focus: { height: 40 } }, { heading: NaN }]) {
    assert.equal(focus(life, [{ ...dog, ...change }], 867, 176, 0.1), life);
  }
  for (const leaving of [false, true]) {
    let pose;
    for (let i = 0; i < 10; i++) pose = focus(life, [dog], 867, 176, 0.1);
    assert.equal(pose.companion.glance, 1);
    const exit = leaving ? { ...life, remoteReturn: 0.1 } : life;
    const dogs = leaving ? [dog] : [];
    for (let i = 0; i < 10; i++) {
      const next = focus(exit, dogs, 867, 176, 0.1);
      assert.ok((next.companion?.glance ?? 0) <= (pose.companion?.glance ?? 0));
      pose = next;
    }
    assert.equal(pose, exit);
  }
});
