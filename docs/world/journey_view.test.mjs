import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyCamera,courtyardCamera} from './journey_view.js';

test('gate follow camera looks inward from the lane',()=>{
  for(const x of [-250,-94,100]){
    const view=journeyCamera([x,-1065,-1115],0,'follow','gate');
    assert.ok(view.camera[0]<-300);
    assert.ok(view.target[0]>view.camera[0]);
  }
});
test('courtyard camera stops before the office facade',()=>{
  const view=courtyardCamera([190,-1065,-1280],[190,-1065,-1450]);
  assert.ok(view.camera[2]>-1332);
});
test('foyer camera stays on the living-room side of the entry wall',()=>{
 for(const type of ['leash-attach','leash-release','entry-open','entry-close']){
   const v=journeyCamera([855,0,615],0,'follow',type);
   assert.ok(v.camera[0]<953&&v.camera[2]<563);
   assert.deepEqual(v.target,[855,65,615]);
 }
});
