import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../tools/walk_start_probe.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
for(const hz of [30,60]){
 test('level routes transfer weight without a lunge at '+hz+' Hz',{skip},async()=>{
  for(const {name,frames,motionFrames:pose} of await run(hz)){
   if(!['living-to-sink','sofa-to-balcony'].includes(name))continue;
   let transfers=0;
   // From midstance to heel strike takes about half a step. Use actual
   // outsole contact to avoid counting small local bumps as extra steps.
   const span=Math.round(.27*hz);
   for(const [i,f] of frames.entries()){
    const [,height,,,,,,x,z,contact]=pose[i];
    assert.ok(height>=66,name+' hips '+height+' at '+i);
    for(const k of [5,8]){
     const reach=Math.hypot(f[k]-x,f[k+2]-z);
     assert.ok(reach<=42,name+' ankle reach '+reach+' at '+i);
    }
    if(i<span||contact!==3||pose[i-1][9]===3)continue;
    if(frames.slice(i-span,i+1).some(sample=>sample[1]<137))continue;
    const amplitude=Math.max(...pose.slice(i-span,i).map(v=>v[1]))-height;
    assert.ok(amplitude>=3&&amplitude<=5,name+' hip excursion '+amplitude);
    // At 30 Hz the lowest point can fall between two frames.
    assert.ok(height<=Math.min(pose[i-1][1],pose[i+1][1])+(hz===30?.4:0),name+' low at transfer');
    transfers++;
   }
   assert.ok(transfers>0,name+' missing steady double support');
  }
 });
}
