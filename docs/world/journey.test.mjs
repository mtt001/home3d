import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
const make=access=>createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
test('lift departure and stairs return, with full outdoor route',()=>{
 const j=make('lift'),types=j.segments.map(s=>s.type),out=types.indexOf('outdoor-route');
 assert.ok(types.indexOf('lift')<out);assert.ok(types.lastIndexOf('stairs')>out);
 assert.deepEqual(j.segments.at(-1).points.at(-1),j.segments[0].points[0]);
 assert.ok(Math.abs(j.seek(j.total).t-1)<1e-9);
});
test('stairs option and playback',()=>{
 const j=make('stairs');assert.equal(j.segments.filter(s=>s.type==='stairs').length,2);
 assert.ok(!j.segments.some(s=>s.type==='lift'));j.play();assert.ok(j.update(.1).time>0);j.pause();
});
test('segment handlers enter and exit on seeking',()=>{
 const events=[];
 const j=createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,
   handlers:{'indoor-walk':{enter:()=>events.push('enter'),exit:()=>events.push('exit')}}});
 assert.deepEqual(events,['enter']);
 j.seek(j.segments[1].start);
 assert.deepEqual(events,['enter','exit']);
 j.seek(0);assert.deepEqual(events,['enter','exit','enter']);
});
test('return uses all three stair storeys',()=>{
 const j=make('lift'),s=j.segments.find(s=>s.type==='stairs');
 assert.equal(s.points[0][1],-1020);assert.equal(s.points.at(-1)[1],0);
 assert.ok(s.points.some(p=>p[1]===-600));assert.ok(s.points.some(p=>p[1]===-300));
});
test('both dogs follow the same trail at distinct leash distances',()=>{
 const j=make('lift');j.seek(1);
 const a=j.trail(55),b=j.trail(103);
 assert.ok(a.every(Number.isFinite)&&b.every(Number.isFinite));
 assert.notDeepEqual(a,b);
 assert.ok(Math.hypot(...a.map((v,i)=>v-j.sample().position[i]))<=55.001);
});
test('journey starts and ends in the living room',()=>{
 const j=make('lift');
 assert.deepEqual(j.segments[0].points[0],[800,0,220]);
 assert.deepEqual(j.segments.at(-1).points.at(-1),[800,0,220]);
});
