import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {journeyLiftState} from './journey_lift.js';
import {journeyCamera} from './journey_view.js';

const make=access=>createJourney({access,route:{p:[[0,0],[1,0],[0,0]],total:2},
  toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
test('lift call pauses, doors animate and floor display follows the ride',()=>{
  const j=make('lift'),at=(type,n,t)=>{
    const seg=j.segments.filter(s=>s.type===type)[n];
    return journeyLiftState(j.segments,j.seek(seg.start+seg.duration*t));
  };
  assert.equal(j.segments.find(s=>s.type==='lift-call').duration,3);
  assert.deepEqual([.01,.34,.68,.99].map(t=>at('lift-call',0,t).floor),[0,1,2,2]);
  assert.equal(at('lift-call',0,.5).open,0);
  assert.equal(at('lift-open',0,.01).floor,3);
  assert.equal(at('lift-call',0,.5).callFloor,3);
  const half=value=>assert.ok(Math.abs(value-.5)<1e-8);
  half(at('lift-open',0,.5).open);
  half(at('lift-close',0,.5).open);
  assert.deepEqual([.01,.3,.6,.99].map(t=>at('lift',0,t).floor),[3,2,1,0]);
  assert.equal(at('lift-open',1,.5).height,-1020);
  half(at('lift-close',1,.5).open);
  assert.ok(!make('stairs').segments.some(s=>s.type.startsWith('lift')));
});
test('lift and stair cameras use the cabin corner and stair trail',()=>{
  const lift=journeyCamera([1240,-300,297],0,'follow','lift');
  assert.ok(lift.camera[0]>1157&&lift.camera[0]<1317);
  assert.ok(Math.abs(lift.target[0]-1177)<10);
  assert.ok(lift.camera[1]+300<240&&lift.camera[2]>243&&lift.camera[2]<345);
  const stair=journeyCamera([1200,-450,143],0,'follow','stairs',[1100,-500,143]);
  assert.deepEqual(stair.camera,[1100,-320,143]);
});
