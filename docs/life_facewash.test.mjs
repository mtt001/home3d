import test from 'node:test';
import assert from 'node:assert/strict';
import {facewashTargets} from './life_facewash.js';
import {parse} from './nl_grammar.js';
test('facewash goals are finite and return to rest',()=>{
  assert.deepEqual(facewashTargets(0),facewashTargets(24));
  for(let t=0;t<24;t+=1/60)assert.ok(facewashTargets(t).flat().every(Number.isFinite));
});
