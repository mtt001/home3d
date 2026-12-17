import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
const make=access=>createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
test('lift departure and lift return, with full outdoor route',()=>{
 const j=make('lift'),types=j.segments.map(s=>s.type),out=types.indexOf('outdoor-route');
 assert.ok(types.indexOf('lift')<out);assert.ok(types.lastIndexOf('lift')>out);assert.ok(!types.includes('stairs'));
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
 const j=make('stairs'),s=j.segments.filter(s=>s.type==='stairs').at(-1);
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
 assert.deepEqual(j.segments[0].points[0],[740,0,350]);
 assert.deepEqual(j.segments.at(-1).points.at(-1),[740,0,350]);
});
test('journey labels describe all stages in Chinese',()=>{
 const j=make('lift'),names=new Set(j.segments.map(s=>s.label));
 for(const name of ['客廳出發','走到大門','搭電梯','搭電梯上樓','回家','庭院','警衛室前','出大門','戶外路線','回程'])
   assert.ok(names.has(name),name);
 assert.ok(new Set(make('stairs').segments.map(s=>s.label)).has('走樓梯'));
});
test('legacy wide camera resolves to follow and indoor camera stays above the owner',async()=>{
 const {journeyCamera}=await import('./journey_view.js');
 assert.notEqual(journeyCamera([740,0,350],1,'wide','indoor-walk').camera[1],4000);
 // Inside the 4C unit the follow camera stands behind the owner, above the head but under the ceiling.
 const cam=journeyCamera([740,0,350],1,'follow','indoor-walk').camera;
 assert.ok(cam[1]>170&&cam[1]<280);
});
test('outdoor samples and trailing dogs use local ground height',()=>{
 const j=createJourney({route:{p:[[0,0],[10,0],[0,0]],total:20},
   toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],
   ground:x=>x*x});
 const outdoor=j.segments.find(s=>s.type==='outdoor-route');
 j.seek(outdoor.start+outdoor.duration*.4);
 const [x,y]=j.sample().position;
 assert.ok(Math.abs(y-(x/100)**2*100)<1e-6);
 const [dx,dy]=j.trail(85);
 assert.ok(Math.abs(dy-(dx/100)**2*100)<1e-6);
});
test('lift-mode return rides the lift up to 4F and mirrors the door timing',()=>{
 const j=make('lift'),out=j.segments.findIndex(s=>s.type==='outdoor-route'),back=j.segments.slice(out+1);
 const ride=back.find(s=>s.type==='lift');
 assert.ok(ride&&!back.some(s=>s.type==='stairs'));
 assert.equal(ride.points[0][1],-1020);assert.equal(ride.points.at(-1)[1],0);
 const kinds=back.map(s=>s.type).filter(t=>t.startsWith('lift'));
 assert.deepEqual(kinds,['lift-call','lift-open','lift-close','lift','lift-open','lift-close']);
 assert.equal(back.at(-1).points.at(-1)[1],0);
 assert.ok(back.some(s=>s.label==='搭電梯上樓')&&back.at(-1).label==='回家');
 assert.equal(back.filter(s=>s.type==='entry-open').length,1);
});
test('stairs-mode return still climbs the stairs',()=>{
 const j=make('stairs'),out=j.segments.findIndex(s=>s.type==='outdoor-route');
 assert.ok(j.segments.slice(out).some(s=>s.type==='stairs'));
 assert.ok(!j.segments.some(s=>s.type.startsWith('lift')));
});

test('both ground routes stop at the north guard window on departure and return',()=>{
 for(const access of ['stairs','lift']){
   const journey=make(access), ss=journey.segments;
   const stops=ss.filter(s=>s.type==='management'&&s.length===0);
   assert.equal(stops.length,2);
   for(const stop of stops)assert.deepEqual(stop.points[0],[235,-1065,-1140]);
   for(const stop of stops){
     const state=journey.seek(stop.start+.8);
     assert.equal(state.moving,false);
     assert.ok(state.direction[2]<0 && state.direction[0]<0);
   }
   const i=ss.indexOf(stops[1]);
   assert.ok(ss.slice(0,i).some(s=>s.type==='outdoor-route'));
   assert.deepEqual(ss[i-1].points[0],[-94,-1065,-1115]);
   assert.deepEqual(ss[i+1].points.at(-1),[450,-1065,-850]);
 }
});
