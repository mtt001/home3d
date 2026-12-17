import test from 'node:test';
import assert from 'node:assert/strict';
import {CORE} from '../building_core.js';
import {createJourney} from './journey.js';
import {createIndoorDogs} from './journey_indoor.js';

const DT=1/30;
const make=()=>createJourney({access:'lift',route:{p:[[0,0],[1,0],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});

test('both dogs clear the lift threshold after each ride, including the full return',()=>{
  const j=make(),dogs=createIndoorDogs();
  let rides=0,samples=0;
  for(let i=0;i<j.segments.length;i++){
    const ride=j.segments[i];
    if(ride.type!=='lift')continue;
    const close=j.segments[i+1];
    assert.equal(close?.type,'lift-open'); // doors open on arrival
    const closeIdx=j.segments.findIndex((s,k)=>k>i+1&&s.type==='lift-close');
    assert.ok(closeIdx>i,`ride ${rides+1} has a following lift-close`);
    const end=j.segments[closeIdx].start+j.segments[closeIdx].duration;
    let last;
    for(let t=ride.start;t<=end+1e-8;t+=DT){
      const sample=j.seek(t);
      last=dogs.step({segments:j.segments,sample,trail:j.trail,dt:DT});
      if(sample.segment===closeIdx)assert.ok(last.every(d=>d.position[0]<CORE.lift.doorX-12), "threshold must be clear before closing");
      samples++;
    }
    assert.equal(last.length,2);
    assert.ok(last.every(d=>d.position[0]<CORE.lift.doorX-12),`ride ${rides+1}: dogs at ${last.map(d=>d.position[0]).join(', ')}`);
    rides++;
  }
  assert.equal(rides,2,'outbound and return lift rides');
  assert.ok(samples>100,`expected enough 1/30 s samples, got ${samples}`);
  assert.equal(j.seek(j.total).type,'indoor-walk','journey completes the full return home');
});
