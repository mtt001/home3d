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
import {woodRoom} from './living_finish.js';
import {readFileSync} from 'node:fs';
test('timber continues through entry and living spaces, not wet or service rooms',()=>{
  const {rooms}=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  assert.ok(woodRoom('玄關'));
  assert.deepEqual(rooms.map(r=>r.name).filter(n=>!woodRoom(n)).sort(),['廚房','後陽台','浴廁'].sort());
});
