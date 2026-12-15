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
   // Inside the dining room, level with the door, never behind the door wall or outside the flat.
   assert.ok(v.camera[0]<945&&v.camera[0]>25&&v.camera[2]>15&&v.camera[2]<690);
   assert.deepEqual(v.target,[855,65,615]);
 }
});
test('leash handling frames the owner and both dogs',async()=>{
 const {frameEntryParty}=await import('./journey_view.js');
 const positions=[[855,0,615],[823,0,642],[887,0,588]];
 const v=frameEntryParty({camera:[920,250,420],target:[855,65,615]},positions);
 assert.ok(v.target.every(Number.isFinite));
 assert.equal(v.target[0],855);assert.equal(v.target[2],615);
});
