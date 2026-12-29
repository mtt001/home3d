import test from 'node:test';
import assert from 'node:assert/strict';
import {DINING_APPROACH_RAIL} from './dog_dining_frame.js';
import {measureDining} from '../tools/dog_dining_probe.mjs';
const modulePath=process.env.HOME3D_THREE_MODULE;
test('both dogs clear the lowered approach rail with their chins throughout the meal',{skip:!modulePath},async()=>{
  assert.equal(23-DINING_APPROACH_RAIL,8);
  const results=await measureDining(modulePath);
  for(const {id,clearance} of results){
    assert.equal(clearance[23].head,0,id+' original rail intersects head');
    assert.ok(clearance[DINING_APPROACH_RAIL].head>=.5,id+' chin clearance');
    // The loft includes the neck. At this height its surface still crosses the rail.
    assert.equal(clearance[DINING_APPROACH_RAIL].neck,0,id+' recorded neck intersection');
  }
});
