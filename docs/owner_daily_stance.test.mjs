import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyStance, freeHandRest } from './owner_daily_stance.js';

test('only stationary eligible scenes receive a planted stance',()=>{
  assert.equal(dailyStance('phone',1,false).k,.65);
  assert.equal(dailyStance('drink',1,true),null);
  assert.equal(dailyStance('cook',1,false),null);
  const s=dailyStance('bed',1,false);
  assert.equal(s.liftL+s.liftR,0);
  assert.ok(s.side*s.k>0);
});
test('free phone hand rests beside the thigh',()=>{
  const [x,f,h]=freeHandRest('L');
  assert.ok(x<0 && Math.abs(x)<24 && Math.abs(f)<12 && h<92);
});
