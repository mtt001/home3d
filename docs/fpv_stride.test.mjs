import test from 'node:test';
import assert from 'node:assert/strict';
import {createStride} from './fpv_stride.js';

test('separates alternating first-person footfalls by 8 cm along yaw-right', () => {
  const stride = createStride({stride:10});
  const steps = stride.advance({x:20,y:0,fromX:0,fromY:0,yaw:0});
  assert.deepEqual(steps.map(({x,y,side}) => ({x,y,side})), [
    {x:2,y:0,side:'left'}, {x:28,y:0,side:'right'}
  ]);
  stride.reset();
  const turned = stride.advance({x:0,y:20,fromX:0,fromY:0,yaw:Math.PI / 2});
  assert.ok(Math.abs(turned[0].x) < 1e-10);
  assert.equal(turned[0].y, 2);
});

test('ignores teleports and resets accumulated partial stride', () => {
  const stride = createStride({stride:10});
  stride.advance({x:6,y:0,fromX:0,fromY:0,yaw:0});
  assert.deepEqual(stride.advance({x:100,y:0,fromX:6,fromY:0,yaw:0}), []);
  assert.deepEqual(stride.advance({x:4,y:0,fromX:0,fromY:0,yaw:0}), []);
});
