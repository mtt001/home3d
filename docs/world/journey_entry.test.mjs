import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {entryDoorAmount,entryDoorIntervals,entryParty} from './journey_entry.js';
const make=()=>createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0});
test('entry opens before crossing and closes after the party clears, both ways',()=>{
 const j=make(),intervals=entryDoorIntervals(j.segments);
 const at=(type,n,t)=>{const s=j.segments.filter(s=>s.type===type)[n];return entryDoorAmount({...j.seek(s.start+s.duration*t),entryDoors:intervals});};
 for(let n=0;n<2;n++){
   assert.ok(Math.abs(at('entry-open',n,.5)-.5)<1e-8);
   assert.ok(Math.abs(at('entry-close',n,.5)-.5)<1e-8);
   assert.equal(entryDoorAmount({...j.seek(intervals[n][0]+.01),entryDoors:intervals}),1);
 }
 assert.equal(entryDoorAmount({...j.seek(0),entryDoors:intervals}),0);
});
test('dogs attach at the foyer, release on return and settle at their home positions',()=>{
 const j=make(),homes=[[770,0,255],[835,0,300]];
 const dogs=s=>entryParty(j.segments,s,homes);
 const attach=j.segments.find(s=>s.type==='leash-attach'),release=j.segments.find(s=>s.type==='leash-release');
 assert.equal(attach.duration,2);assert.deepEqual(dogs(j.seek(0)).map(d=>d.leash),[0,0]);
 assert.ok(dogs(j.seek(attach.start+1)).every(d=>d.excited&&d.leash>0));
 assert.ok(dogs(j.seek(release.start+1)).every(d=>d.free&&d.leash>0&&d.leash<1));
 assert.deepEqual(dogs(j.seek(j.total)).map(d=>d.position),homes);
});
