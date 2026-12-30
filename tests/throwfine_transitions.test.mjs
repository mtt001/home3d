import test from 'node:test';
import assert from 'node:assert/strict';
import {make} from './throwfine_game_fixture.mjs';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
for(const fps of [10,30,60])test('game ends and cancels into ordinary poses at '+fps+' fps',{skip},async()=>{
 const A=await make(process.cwd()),{S}=A,dt=1/fps;
 const run=n=>{let r;for(let i=0;i<Math.round(n*fps);i++)r=A.frame(dt);return r;};
 for(const phase of ['tease','ready','throw'])for(const age of [.1,.4,.8,1.2])for(const mode of ['stand','walk','sit']){
  A.cancel();S.walk=false;S.extra={};S.gesture=null;run(2);
  A.set(phase);run(age);A.cancel();
  S.walk=mode==='walk';S.extra=mode==='sit'?{seated:true,seatOffset:0,y:40}:{};
  for(let i=0;i<Math.round(fps*1.2);i++){
   const r=A.frame(dt);if(!r?.d)continue;
   assert.ok(r.d.head<=180/fps+.2,phase+' '+age+' '+mode+' head '+r.d.head);
   assert.ok(Math.max(r.d.footl,r.d.footr)<=Math.max(6,360/fps)+2,phase+' '+mode+' foot');
  }
  S.walk=false;S.extra={};
 }
});
