import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createHomeDogJourney,dogCamera} from './home_dog_journey.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const homes=model.furniture.filter(f=>f.category==='dog');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function brainAtDoor(){
  const items=model.furniture.map(f=>({...f}));
  items.filter(f=>f.category==='dog').forEach((f,i)=>Object.assign(f,{x:900-i*20,y:570+i*25}));
  return makeDogBrain(model,items);
}
function run(brain,journey,done,dt){
  for(let i=0;i<500&&!done();i++){brain.update(dt);journey.update(dt);}
  assert.ok(done(),'journey must finish');
  assert.deepEqual(journey.failures,[]);
}
test('real model departure and return at low FPS retain runtime poses',()=>{
  const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));
  const j=createHomeDogJourney({getBrain:()=>brain,getDogs:()=>homes});
  j.start(d=>({x:910+(d.name==='瑪吉'?-35:35),y:602}));
  assert.equal(j.ready,false);
  run(brain,j,()=>j.ready,.5);
  assert.ok(brain.poses.every(p=>distance(p,{x:910,y:602})<65));
  j.cancel();
  const returning=brainAtDoor();
  const back=createHomeDogJourney({getBrain:()=>returning,getDogs:()=>homes});
  back.start(d=>d,true);
  run(returning,back,()=>back.phase==='returned',.5);
  back.cancel();
  const final=returning.poses.map(p=>({...p}));
  for(const p of final)assert.ok(distance(p,homes.find(h=>h.id===p.id))<30);
  returning.update(0);
  for(const p of returning.poses)assert.equal(distance(p,final.find(q=>q.id===p.id)),0);
});
test('unreachable route reports failure and releases control',()=>{
  const brain={poses:[{id:'a',x:0,y:0}],findDogPath:()=>[],setGuideRoute(){},resumeDog(){}};
  const j=createHomeDogJourney({getBrain:()=>brain,getDogs:()=>[{id:'a'}]});
  j.start(()=>({x:100,y:0}));assert.deepEqual(j.failures,['a']);
  j.cancel();assert.equal(j.phase,'idle');
});
test('slow brain cannot be marked arrived by elapsed time',()=>{
  const brain={poses:[{id:'a',x:0,y:0}],findDogPath:()=>[{x:0,y:0},{x:100,y:0}],
    pauseDog(){},resumeDog(){},setGuideRoute(){},setGuideProgress(){}};
  const j=createHomeDogJourney({getBrain:()=>brain,getDogs:()=>[{id:'a'}]});
  j.start(()=>({x:100,y:0}));j.update(.5);assert.equal(j.ready,false);
  for(let i=0;i<30;i++)j.update(.5);
  assert.deepEqual(j.failures,['a']);
});
test('camera follows selected dog at 30 cm',()=>{
  assert.deepEqual(dogCamera({x:20,y:30,heading:0},5,10),{x:15,y:30,z:20,yaw:Math.PI/2});
});

test('indoor departure stages both dogs apart at the entry and nearby',async()=>{
  const {indoorDepartureTargets}=await import('./home_dog_journey.js');
  const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));
  for(const point of [{x:910,y:602},{x:900,y:580},{x:930,y:620}]){
    const targets=indoorDepartureTargets(point,homes,brain);
    const ends=homes.map(d=>{
      const target=targets.get(d.id);assert.ok(target,JSON.stringify(point));
      assert.ok(target.x<=900);
      const end=brain.findDogPath(d.id,target).at(-1);
      assert.ok(end&&distance(end,target)<=25);return end;
    });
    assert.ok(distance(...ends)>=30,JSON.stringify(ends));
  }
});
