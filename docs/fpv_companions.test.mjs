import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDogBrain } from './dog_brain.js';
import { walkingCompanions } from './fpv_events.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('passing the living room with the actual nav grid keeps both dogs out of the stride', () => {
  for (const y of [375, 385, 395, 404, 425, 450]) {
    const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
    const brain = makeDogBrain(model, model.furniture), follow = walkingCompanions();
    const owner = {x: 656, y}, dt = 1/60;
    let drive = 0, previous, travelled = [0, 0];
    // Approach, press W for 1.3 s, release. On y=404 the old ±Y target
    // sent 莎拉 to within 1.2 cm of the owner's centre.
    for (let frame = -100; frame < 160; frame++) {
      const dogs = brain.update(dt);
      assert.equal(dogs.length, 2);
      const go = frame >= 0 && frame < 78;
      drive += (Number(go) - drive) * (1 - Math.exp(-(go ? 12 : 22) * dt));
      owner.x += drive * 150 * dt;
      follow.update(owner, Math.PI/2, dt);
      for (const [i, dog] of dogs.entries()) {
        const gap = distance(owner, dog);
        if (gap < 210) brain.setChaseTarget(dog.id, follow.target(dog, dogs, brain));
        if (frame < 0) continue;
        assert.ok(gap > 45, 'dog steps under owner on y=' + y);
        const delta = distance(previous[i], dog);
        assert.ok(delta < 100 * dt, 'dog must move continuously');
        travelled[i] += delta;
      }
      assert.ok(distance(...dogs) > 45, 'pair crowds together on y=' + y);
      previous = dogs.map(({x, y}) => ({x, y}));
    }
    assert.ok(travelled.every(cm => cm > 30), 'both dogs must actually follow');
  }
});

test('side steps follow travel, stagger the pair, and ignore looking around at rest', () => {
  const follow = walkingCompanions(), p = {x: 0, y: 0};
  const pair = [{id: 1, x: -55, y: -45}, {id: 2, x: -65, y: -70}];
  follow.update(p, 0, .02);
  p.x += 2;
  follow.update(p, 0, .02);
  const targets = pair.map(dog => follow.target(dog, pair, {}));
  assert.ok(targets.every(t => t.y < -50 && t.x < 0));
  assert.ok(distance(...targets) > 60);
  follow.update(p, Math.PI, .6);
  assert.ok(follow.target(pair[0], pair, {}).y < -50);
  // A dog directly in front should sidestep instead of running at us.
  const dog = {id: 1, x: 33, y: -3};
  p.x += 2;
  follow.update(p, 0, .02);
  const safe = follow.target(dog, [dog], {});
  assert.ok(safe.x > dog.x && safe.y < -50);
  // Don't reuse an old flank on switching rooms.
  follow.update({x: 605, y: 40}, 0, .02);
  const next = {id: 1, x: 660, y: 30};
  assert.ok(follow.target(next, [next], {}).x > 650);
});

test('when nav snaps a flank to the centre of a narrow hall the dogs fall into single file', () => {
  const follow = walkingCompanions(), p = {x: 150, y: 250};
  const dogs = [{id: 1, x: 130, y: 280}, {id: 2, x: 160, y: 290}];
  follow.update(p, 0, .02);
  const targets = dogs.map(dog => follow.target(dog, dogs, {playPoint: () => p}));
  assert.ok(targets.every(t => t.y > p.y + 60 && Math.abs(t.x - p.x) < 20));
  assert.ok(targets[1].y - targets[0].y > 50);
});
