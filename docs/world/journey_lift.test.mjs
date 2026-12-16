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
  const lift=journeyCamera([1240,-300,342],0,'follow','lift');
  assert.ok(lift.camera[0]>1157&&lift.camera[0]<1317);
  assert.ok(Math.abs(lift.target[0]-1177)<10);
  assert.ok(lift.camera[1]+300<240&&lift.camera[2]>288&&lift.camera[2]<390);
  const stair=journeyCamera([1200,-450,143],0,'follow','stairs',[1100,-500,143]);
  assert.deepEqual(stair.camera,[1100,-320,143]);
});
test('call starts at the previous landing and stays within the building floors',()=>{
 const j=make('lift'),call=j.segments.find(s=>s.type==='lift-call');
 for(let parked=0;parked<=3;parked++){
   const states=[0,.25,.5,.75,.999,1].map(t=>{
     const time=call.start+call.duration*Math.min(t,.999999);
     return journeyLiftState(j.segments,j.seek(time),parked);
   });
   assert.equal(states[0].floor,parked);
   assert.ok(states.every(s=>s.floor>=parked&&s.floor<=3&&s.open===0));
   assert.ok(states.every((s,i)=>i===0||s.floor>=states[i-1].floor));
   assert.equal(journeyLiftState(j.segments,j.seek(call.start+call.duration+.01),parked).floor,3);
 }
});
test('core floor display elevations match the surveyed model data',async()=>{
 const {CORE}=await import('../building_core.js');
 const {readFile}=await import('node:fs/promises');
 const model=JSON.parse(await readFile(new URL('../model.json',import.meta.url),'utf8'));
 assert.deepEqual([...CORE.floorHeights],model.buildingCore.floorHeights);
});
test('lift state on the way home: car rests on 1F, rides up and the indicator reads 1 to 4',()=>{
 const j=make('lift'),out=j.segments.findIndex(s=>s.type==='outdoor-route');
 const back=j.segments.slice(out+1),at=(type,t)=>{
  const seg=back.find(s=>s.type===type);
  return journeyLiftState(j.segments,j.seek(seg.start+seg.duration*t));};
 const first=at('lift-call',.5);
 assert.equal(first.floor,0);assert.equal(first.open,0);assert.equal(first.callFloor,0);assert.equal(first.moving,false);
 assert.equal(at('lift-open',1).open,1);
 assert.deepEqual([.01,.3,.6,.99].map(t=>at('lift',t).floor),[0,1,2,3]);
 const top=j.segments.filter(s=>s.type==='lift-open').at(-1);
 assert.equal(journeyLiftState(j.segments,j.seek(top.start+top.duration)).floor,3);
 assert.equal(journeyLiftState(j.segments,j.seek(top.start+top.duration)).open,1);
 assert.equal(journeyLiftState(j.segments,j.seek(j.total)).open,0);
});

test('call lamp lights on the button press and goes dark when the car arrives; both displays count 4,3,2,1 with the ride',()=>{
  const j=make('lift'),seg=(type,n)=>j.segments.filter(s=>s.type===type)[n];
  const st=(s,t)=>journeyLiftState(j.segments,j.seek(s.start+s.duration*t));
  const call=seg('lift-call',0),open=seg('lift-open',0);
  assert.equal(st(call,.5).callFloor,3,'lit while the car is coming');
  assert.equal(st(open,.05).callFloor,undefined,'dark on arrival');
  const ride=seg('lift',0),floors=[0,.2,.4,.6,.8,.99].map(t=>st(ride,t).floor);
  assert.deepEqual(floors.filter((f,i)=>i===0||f!==floors[i-1]),[3,2,1,0],'floor display counts 4F to 1F in step with the car');
  assert.ok(st(seg('lift-open',1),.5).open>0&&st(seg('lift-open',1),.5).open<1);
});
