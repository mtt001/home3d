import test from 'node:test';
import assert from 'node:assert/strict';
import { targets } from './life_story.js';

test('he stretches after sitting up',()=>{
  assert.ok(targets('wake',5.2).every(([,,h])=>h>130));
});
test('wake hands stay near the thighs before the first dog greeting',()=>{
  for(const t of [6.5,6.97,7.4]) for(const [s,f,h] of targets('wake',t)){
    assert.ok(Math.abs(s)<=20 && f<=22 && h<=80, [t,s,f,h].join(','));
  }
});
