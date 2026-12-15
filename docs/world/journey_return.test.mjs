import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {routeSlice,shortestRouteEnd,nearestRoutePoint} from './journey_return.js';
import {groundCoreRoute} from './journey_core_route.js';
const make=()=>createJourney({route:{p:[[0,0],[100,0],[0,0]],total:200},
  toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0});
test('route slices preserve direction and elevation',()=>{
 const s={points:[[0,0,0],[10,10,0],[20,10,0]],lengths:[0,Math.sqrt(200),Math.sqrt(200)+10],length:Math.sqrt(200)+10,surfaceOffsets:[0,1,2]};
 const r=routeSlice(s,s.length,0);
 assert.deepEqual(r.points,[...s.points].reverse());assert.deepEqual(r.surfaceOffsets,[2,1,0]);
 assert.equal(shortestRouteEnd(100,30),0);assert.equal(shortestRouteEnd(100,80),100);
 assert.equal(nearestRoutePoint([[0,0],[10,0]],[0,10],[4,2]).at,4);
});
test('ground route follows live named waypoints in entrance order',()=>{
 const w={frontGate:[1,0,0],guardroom:[2,0,0],courtyard:[3,0,0],lift1F:[4,0,0],stair1F:[5,0,0]};
 const core={entrance:{doorX0:10,doorX1:20,north:30},lobby:{x0:20,x1:30,z0:30,z1:40},floorHeights:[0]};
 const p=groundCoreRoute('stairs',w,core);
 assert.deepEqual(p.slice(0,3),[w.frontGate,w.guardroom,w.courtyard]);
 assert.deepEqual(p[3],[15,0,30]);assert.deepEqual(p.at(-1),w.stair1F);
});
test('return from outdoors is continuous and ends via stairs; replay restores route',()=>{
 const j=make(),out=j.segments.find(s=>s.type==='outdoor-route');
 const before=j.seek(out.start+out.duration*.3).position;
 assert.equal(j.returnHome(),true);
 const after=j.sample().position;
 assert.ok(Math.hypot(...before.map((v,i)=>v-after[i]))<.001);
 const oi=j.segments.findIndex(s=>s.type==='outdoor-route');
 assert.ok(j.segments.slice(oi+2).some(s=>s.type==='stairs'));
 j.seek(j.total);j.reset();assert.equal(j.segments.filter(s=>s.type==='outdoor-route').length,1);
});
test('indoor return retraces to the living room',()=>{
 const j=make();j.seek(2);assert.equal(j.returnHome(),true);j.setSpeed(20);
 for(let i=0;i<5;i++)j.update(.1);
 assert.equal(j.sample().finished,true);assert.equal(j.sample().time,0);
});
