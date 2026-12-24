import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';

test('outdoor sniff stops alternate dogs and hold the party in place',()=>{
  const j=createJourney({route:{p:[[0,0],[500,0],[0,0]],total:1000},
    toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const s=j.segments.find(s=>s.type==='outdoor-route');
  assert.ok(s.sniffs.length>=4);
  s.sniffs.forEach((stop,i)=>{
    const gap=stop.distance-(s.sniffs[i-1]?.distance??0);
    assert.ok(gap>=15000&&gap<=25000);
    assert.equal(stop.dog,i%2);
    // every earlier stop (the other sniffs, and once a walk the pick-up) has held the party that long
    const delay=s.stops.filter(v=>v.distance<stop.distance).reduce((n,v)=>n+v.duration,0);
    const start=s.start+stop.distance/s.length*s.moveDuration+delay;
    const a=j.seek(start+.2),b=j.seek(start+1.4);
    assert.equal(a.sniff.dog,i%2);
    assert.deepEqual(a.position,b.position);
  });
});
