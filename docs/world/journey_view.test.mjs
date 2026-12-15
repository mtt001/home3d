import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyCamera} from './journey_view.js';

test('gate follow camera looks inward from the lane',()=>{
  for(const x of [-250,-94,100]){
    const view=journeyCamera([x,-1065,-1115],0,'follow','gate');
    assert.ok(view.camera[0]<-300);
    assert.ok(view.target[0]>view.camera[0]);
  }
});
