import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../tools/walk_start_probe.mjs';
import {readFileSync} from 'node:fs';
function limits(r){
 return {low:Math.min(...r.motionFrames.map(f=>f[1])),
  reach:Math.max(...r.frames.flatMap((f,i)=>[5,8].map(k=>Math.hypot(f[k]-r.motionFrames[i][7],f[k+2]-r.motionFrames[i][8]))))};
}
for(const hz of [30,60]){
 test('saved base exposes lunge '+hz,()=>{
  const base=JSON.parse(readFileSync(new URL('../../codex-handoff/walk/e195-'+hz+'.json',import.meta.url)));
  assert.ok(base.filter(r=>['living-to-sink','sofa-to-balcony'].includes(r.name)).some(r=>{const l=limits(r);return l.low<66||l.reach>42;}));
 });
 test('actual hips and ankle reach '+hz,async()=>{
  for(const r of await run(hz)){
   if(!['living-to-sink','sofa-to-balcony'].includes(r.name))continue;
   const l=limits(r);assert.ok(l.low>=66,r.name+' hips '+l.low);assert.ok(l.reach<=42,r.name+' reach '+l.reach);
   const f=r.motionFrames, peaks=[];
   for(let i=2;i<f.length-2;i++)if(r.frames[i][1]>130&&f[i][1]>=f[i-1][1]&&f[i][1]>f[i+1][1])peaks.push(i);
   assert.ok(peaks.length>0,r.name+' steady peaks');
   for(const i of peaks){
    const end=Math.min(f.length-1,i+Math.round(hz*.3));
    const trough=Math.min(...f.slice(i,end+1).map(v=>v[1]));
    const amplitude=f[i][1]-trough;
    assert.ok(amplitude>=3&&amplitude<=5,r.name+' step amplitude '+amplitude);
    assert.ok(f.slice(i,end+1).some(v=>v[9]===3),r.name+' double support');
   }
  }
 });
}
