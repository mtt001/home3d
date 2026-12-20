import test from 'node:test';
import assert from 'node:assert/strict';
import { eatenFraction, flight, interval, pourDuration, release } from './life_portions.js';
import { smooth } from './life_story.js';
import { grainPath, growPile, settledGrains } from './life_feed_landing.js';

function pile(time, x = -13) {
  const meal = {
    parent: { position: { x, z: -38 } },
    position: {},
    scale: { set(x, y, z) { Object.assign(this, { x, y, z }); } },
  };
  const fill = smooth(time / pourDuration);
  growPile(meal, flight + time, fill);
  return { meal, fill };
}

function sample(time, x) {
  const { meal, fill } = pile(time, x);
  const grains = [];
  settledGrains((...p) => grains.push(p), meal, flight + time, fill);
  return grains;
}

test('all 86 landings per bowl continue from the falling arc, even on slot reuse', () => {
  for (const x of [-13, 14]) {
    const start = { x, y: 87, z: -38 };
    for (let i = 0; i < 86; i++) {
      const t = i * interval;
      const { meal } = pile(t, x);
      let end;
      grainPath((...p) => { end = p; }, meal, i, -1e-7, start, 1);
      const hit = sample(t, x)[i % 42];
      for (let k = 0; k < 4; k++) assert.ok(Math.abs(hit[k] - end[k]) < 0.001);
      if (i >= 42) assert.ok(sample(t - 1e-5, x)[i % 42][3] < 0.001);
    }
  }
});

test('kibble starts on the floor, bounces twice and spreads inside the rim without a rewind pop', () => {
  const frame = sample(0.11);
  assert.equal(frame.filter(p => p[3] > 0).length, 7);
  const distance = ([x, , z]) => Math.hypot(x + 13, z + 38);
  assert.ok(frame.slice(0, 4).some(p => distance(p) > 2.5));
  assert.ok(distance(sample(0.6)[3]) > distance(frame[3]) + 2);
  assert.ok(Math.abs(sample(0)[0][1] - 7.76) < 0.001);
  const first = t => sample(t)[0][1];
  assert.ok(first(0.057) > first(0) + 1.4);
  assert.ok(first(0.14) > first(0.115) + 0.1 && first(0.14) < first(0.057));
  for (let i = 0; i <= 420; i++) {
    for (const [x, y, z, size] of sample(i / 240)) {
      if (size === 0) continue;
      const radius = Math.hypot(x + 13, z + 38);
      assert.ok(y - 0.78 * size > 6.9);
      assert.ok(radius + size < Math.min(9, 7 + (y - 7) * 2 / 7));
    }
  }
  assert.deepEqual(sample(1.7), sample(3));
  assert.deepEqual(sample(0.11), frame);
});

test('lifeLandings=off keeps the previous pile animation', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeLandings=off' };
    assert.equal((await import('./life_feed_landing.js?off')).landings, false);
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});

test('three mouthfuls leave intact grains and a stationary pile between dips for each dog', () => {
  function bowl(t, index) {
    const elapsed = t - release(index);
    const { meal } = pile(elapsed - flight, index ? 14 : -13);
    const fill = 1 - eatenFraction(t, index);
    growPile(meal, elapsed, fill);
    const grains = [];
    settledGrains((...p) => { if (p[3] > 0) grains.push(p); }, meal, elapsed, fill);
    return { grains, height: meal.position.y, width: meal.scale.x };
  }
  for (const index of [0, 1]) {
    const at = t => bowl(t + index * 0.15, index);
    const frames = [11.4, 11.95, 12.86, 13.8].map(at);
    assert.deepEqual(frames.map(f => f.grains.length), [42, 28, 14, 0]);
    assert.deepEqual(at(12.25), frames[1]);
    assert.deepEqual(at(13.17), frames[2]);
    assert.deepEqual(frames[3], { grains: [], width: 0, height: 7 });
    let previous = frames[0];
    for (let n = 1; n <= 144; n++) {
      const next = at(11.4 + n / 60);
      assert.ok(next.height <= previous.height && previous.height - next.height < 0.25);
      assert.ok(next.width <= previous.width && previous.width - next.width < 0.05);
      assert.ok(next.grains.length <= previous.grains.length);
      previous = next;
    }
  }
  assert.ok(eatenFraction(11.55, 0) > 0);
  assert.equal(eatenFraction(11.55, 1), 0);
});

test('opting out of bite portions restores continuous depletion', async () => {
  const old = globalThis.location;
  try {
    globalThis.location = { search: '?lifeBitePortions=off' };
    const portions = await import('./life_portions.js?continuous');
    assert.equal(portions.bitePortions, false);
    assert.equal(portions.eatenFraction(12, 0), smooth((12 - 11.12) / 2.63));
  } finally {
    if (old === undefined) delete globalThis.location;
    else globalThis.location = old;
  }
});
