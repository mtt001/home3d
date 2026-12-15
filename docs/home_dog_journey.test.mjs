import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeDogJourney,dogCamera} from './home_dog_journey.js';

test('journey progresses through runtime routes and releases dogs on cancel',()=>{
  const calls=[], dogs=[{id:'a'},{id:'b'}];
  const brain={poses:dogs.map(d=>({...d,x:0,y:0})),
    findDogPath:(_,t)=>[{x:0,y:0},t],
    pauseDog:id=>calls.push(['pause',id]),resumeDog:id=>calls.push(['resume',id]),
    setGuideRoute:()=>{},setGuideProgress:()=>{}};
  const j=createHomeDogJourney({getBrain:()=>brain,getDogs:()=>dogs});
  j.start(()=>({x:75,y:0}));
  assert.equal(j.ready,false);
  for(let i=0;i<5;i++)j.update(.25);
  assert.equal(j.ready,true);
  j.cancel();assert.equal(j.phase,'idle');
  assert.equal(calls.filter(c=>c[0]==='resume').length,2);
});
test('unreachable dogs do not block and return releases control',()=>{
  const j=createHomeDogJourney({getBrain:()=>({poses:[],findDogPath:()=>[]}),getDogs:()=>[{id:'a'}]});
  j.start(()=>({x:10,y:0}));assert.equal(j.ready,true);
  j.start(()=>null,true);j.update(.1);assert.equal(j.phase,'idle');
});
test('camera follows chosen dog in plan coordinates at 30 cm',()=>{
  assert.deepEqual(dogCamera({x:20,y:30,heading:0},5,10),{x:15,y:30,z:20,yaw:Math.PI/2});
  assert.equal(dogCamera(null,0,0),null);
});
