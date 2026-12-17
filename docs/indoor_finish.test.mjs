import {test} from 'node:test';
import assert from 'node:assert/strict';
import {indoorFinish} from './living_finish.js';
test('indoor surfaces reuse finishes without sharing across colours or renderers',()=>{
  const T={MeshStandardMaterial:class {constructor(opts){Object.assign(this,opts)}}};
  const glass=indoorFinish(T,'glass','ivory');
  assert.equal(glass.depthWrite,false);
  assert.ok(glass.opacity>0&&glass.opacity<1);
  assert.equal(glass,indoorFinish(T,'glass','ivory'));
  assert.notEqual(glass,indoorFinish(T,'glass','grey'));
  assert.notEqual(glass,indoorFinish({...T},'glass','ivory'));
});
