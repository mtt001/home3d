import test from 'node:test';
import assert from 'node:assert/strict';
import { ELBOW } from './owner_life_pose.js';

test('brush right elbow is tucked inward and down throughout the solve',()=>{
  const [tuck,out,relax]=ELBOW.brushR ?? [];
  assert.ok(tuck>=.8 && out<=-.65 && relax===0);
});
