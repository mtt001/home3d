import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {scan,render,actions,clearance} from './fitness_pose_preview.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('sample every exercise on the real rig', {skip}, async()=>{
 const results=await scan();
 assert.equal(results.length,actions.length);
 for(const {id,frames} of results){
  assert.equal(frames.length,12,id);
  for(const {points} of frames)for(const p of Object.values(points))assert.ok(p.every(Number.isFinite),id);
 }
 const limits={yoWarrior:1.4,kneeTouch:1.4,bdjBow:1.45,tcCloud:1.75,tcMane:1.6};
 const measurements=Object.fromEntries(results.map(m=>[m.id,clearance(m)]));
 if(!process.env.FITNESS_BASELINE) for(const [id,min] of Object.entries(limits))
  assert.ok(measurements[id]>=min,`${id}: clearance ${measurements[id].toFixed(3)} < ${min}`);
 if(process.env.FITNESS_EVIDENCE){
  render(results,process.env.FITNESS_EVIDENCE);
  writeFileSync(process.env.FITNESS_EVIDENCE+'/joints.json',JSON.stringify(results));
  writeFileSync(process.env.FITNESS_EVIDENCE+'/clearance.json',JSON.stringify(measurements,null,2));
 }
});
