import test from 'node:test';
import assert from 'node:assert/strict';
import {captureView,restoreView} from './life_timeline.js';

test('captures a local camera view and restores it from a timeline entry',()=>{
  const camera={position:{value:[1,2,3],toArray(){return this.value},fromArray(v){this.value=v}}};
  const controls={target:{value:[4,5,6],toArray(){return this.value},fromArray(v){this.value=v}},update(){this.updated=true}};
  const view=captureView(camera,controls);
  camera.position.value=[0,0,0];controls.target.value=[0,0,0];
  let leftLife=false;
  assert.equal(restoreView({camera,controls,fpv:{active:true,setActive(v){leftLife=!v}}},view),true);
  assert.deepEqual(camera.position.value,[1,2,3]);
  assert.deepEqual(controls.target.value,[4,5,6]);
  assert.equal(controls.updated,true);
  assert.equal(leftLife,true);
});

test('invalid or unavailable views do not change the camera',()=>{
  const view={eye:[1,2,NaN],aim:[4,5,6]};
  assert.equal(captureView({},{}),undefined);
  assert.equal(restoreView({camera:{},controls:{}},view),false);
});
