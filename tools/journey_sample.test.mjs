import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleSpan, crosses } from './journey_sample.mjs';

test('sampleSpan includes end, omits start, and spaces samples at most 10cm', () => {
  const visits = [];
  sampleSpan([0, 0, 0], [25, 0, 0], (point, t) => visits.push([point, t]));
  assert.equal(visits.length, 3);
  visits.forEach(([point, t], index) => {
    assert.ok(Math.abs(point[0] - (25 * (index + 1)) / 3) < 1e-10);
    assert.equal(t, (index + 1) / 3);
    assert.equal(point[1], 0);
    assert.equal(point[2], 0);
  });
});

test('sampleSpan always makes one visit, including zero length', () => {
  const visits = [];
  sampleSpan([1, 2, 3], [1, 2, 3], (...args) => visits.push(args));
  assert.deepEqual(visits, [[[1, 2, 3], 1]]);
});

test('crosses detects only open-segment penetration of box interior', () => {
  const box = { lo: [0, 0, 0], hi: [1, 1, 1] };
  assert.equal(crosses([-1, 0.5, 0.5], [2, 0.5, 0.5], box), true);
  assert.equal(crosses([-1, 0, 0.5], [2, 0, 0.5], box), false);
  assert.equal(crosses([-1, 0.5, 0.5], [0, 0.5, 0.5], box), false);
  assert.equal(crosses([0.2, 0.2, 0.2], [0.8, 0.8, 0.8], box), true);
});

import * as motion from '../docs/world/journey_continuity.js';

test('Follow limits discontinuities by story time, without changing normal motion or seeks',()=>{
  const from=[2,30,7], to=[302,430,7];
  for(const dt of [.1,5/60]){
    const point=motion.followStep?.(from,to,dt,420);
    assert.ok(Math.abs(Math.hypot(...point.map((x,i)=>x-from[i]))-dt*420)<1e-6);
  }
  assert.equal(motion.followStep?.(from,to,0,420),to);
  assert.equal(motion.followStep?.(from,to,-1,420),to);
  assert.equal(motion.followStep?.(from,to,.1,6000),to);
});

test('Return lead remains on passage side of open door until both ends clear',()=>{
  const door={lo:[1026,-1065,-482],hi:[1034,-790,-338]};
  const dog=[1012,-1035,-485], owner=[1100,-1020,-435];
  assert.ok(crosses(owner,dog,door));
  assert.ok(!crosses(owner,motion.clearLeaf?.(dog,owner,door),door));
  const past=[1012,-1035,-245];assert.equal(motion.clearLeaf?.(past,[1100,-1020,-240],door),past);
  for(const p of [[1012,0,-465],[900,-1035,-460]])
    assert.equal(motion.clearLeaf?.(p,owner,door),p);
});
