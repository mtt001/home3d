import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../tools/walk_start_probe.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const degrees=x=>Math.atan2(Math.sin(x),Math.cos(x))*180/Math.PI;
// Plan coordinates of the clear bends (the gentle one past the kitchen cabinet is left out). Locate them by position so a change in stride
// or frame rate cannot move the sampled look to a different part of the walk.
const bends={
 'living-to-sink':[[612,406,1],[465,411,-1]],
 'sofa-to-balcony':[[466,411,-1],[31,593,-1]],
};
const gap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
for(const hz of [30,60])test('route gaze leads bends and follows straight travel '+hz,{skip},async()=>{
 for(const r of await run(hz)){
  if(!['living-to-sink','sofa-to-balcony'].includes(r.name))continue;
  const f=r.motionFrames;
  for(const [x,y,sign] of bends[r.name]){
   const distance=i=>Math.hypot(f[i][5]-x,f[i][6]-y);
   const apex=f.reduce((best,_,i)=>distance(i)<distance(best)?i:best,0);
   assert.ok(distance(apex)<4);
   const [, ,hips,chest,head]=f[apex-Math.round(.4*hz)];
   const lead=sign*degrees(head-chest);
   assert.ok(lead>=10&&lead<=20,r.name+' head lead '+lead+' at '+apex);
   assert.ok(sign*degrees(chest-hips)>0,r.name+' torso should lead at '+apex);
  }
  for(let i=1;i<f.length;i++)
   assert.ok(gap(f[i][4],f[i-1][4])*hz<5.4,r.name+' sudden head turn '+i);
  const rows=f.map((p,i)=>{
   const q=f[Math.max(0,i-1)];
   return {course:Math.atan2(p[5]-q[5],q[6]-p[6]),speed:Math.hypot(p[5]-q[5],p[6]-q[6])*hz,head:p[4]};
  });
  let count=0;
  for(let i=0;i<rows.length;i++){
   const w=rows.slice(Math.max(0,i-Math.floor(.35*hz)),i+Math.floor(.5*hz)+1);
   if(w.length<.8*hz||w.some(k=>k.speed<65||gap(k.course,rows[i].course)>7*Math.PI/180))continue;
   count++;
   assert.ok(gap(rows[i].head,rows[i].course)<=8*Math.PI/180,r.name+' straight gaze');
  }
  assert.ok(count>0,r.name+' no straight samples');
 }
});
