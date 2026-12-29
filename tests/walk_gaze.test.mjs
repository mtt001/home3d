import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../tools/walk_start_probe.mjs';
const gap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
for(const hz of [30,60])test('route gaze follows straight travel '+hz,async()=>{
 for(const r of await run(hz)){
  if(!['living-to-sink','sofa-to-balcony'].includes(r.name))continue;
  const f=r.motionFrames;
  const rows=f.map((p,i)=>{
   const q=f[Math.max(0,i-1)];
   return {course:Math.atan2(p[5]-q[5],q[6]-p[6]),speed:Math.hypot(p[5]-q[5],p[6]-q[6])*hz,head:p[4]};
  });
  let count=0;
  for(let i=0;i<rows.length;i++){
   const w=rows.slice(Math.max(0,i-Math.floor(.35*hz)),i+Math.floor(.5*hz)+1);
   if(w.length<.8*hz||w.some(k=>k.speed<95||gap(k.course,rows[i].course)>7*Math.PI/180))continue;
   count++;
   assert.ok(gap(rows[i].head,rows[i].course)<=8*Math.PI/180,r.name+' straight gaze');
  }
  assert.ok(count>0,r.name+' no straight samples');
 }
});
