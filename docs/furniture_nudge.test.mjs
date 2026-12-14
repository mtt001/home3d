import test from 'node:test';
import assert from 'node:assert/strict';
import {crossedDragThreshold, nudgePosition} from './furniture_nudge.js';

test('touch taps and six pixel movement stay below the drag threshold', () => {
  const start = {x:20,y:30};
  assert.equal(crossedDragThreshold(start,{x:20,y:30}),false);
  assert.equal(crossedDragThreshold(start,{x:26,y:30}),false);
  assert.equal(crossedDragThreshold(start,{x:26.1,y:30}),true);
  assert.equal(crossedDragThreshold(start,{x:23,y:34}),false);
});

test('nudge follows camera floor heading and its perpendicular after camera rotation', () => {
  assert.deepEqual(nudgePosition({x:100,y:200},{x:0,z:-1,key:'forward'},5),{x:100,y:195});
  assert.deepEqual(nudgePosition({x:100,y:200},{x:0,z:-1,key:'right'},1),{x:101,y:200});
  assert.deepEqual(nudgePosition({x:100,y:200},{x:1,z:0,key:'forward'},5),{x:105,y:200});
  assert.deepEqual(nudgePosition({x:100,y:200},{x:1,z:0,key:'left'},5),{x:100,y:195});
});

test('zero horizontal camera direction leaves the position unchanged', () => {
  assert.deepEqual(nudgePosition({x:1,y:2},{x:0,z:0,key:'forward'},5),{x:1,y:2});
});
