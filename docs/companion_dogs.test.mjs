import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dogStatus,response} from './companion_dogs.js';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';
test('answer poses ease in and out and differ by dog',()=>{
  for(const sara of [true,false]){
    assert.equal(response(0,sara),undefined);
    assert.equal(response(2.4,sara),undefined);
    let previous={nod:0,tilt:0,wag:0};
    for(let i=1;i<144;i++){
      const p=response(i/60,sara);
      assert.ok(Math.abs(previous.nod-p.nod)<.05);
      assert.ok(Math.abs(previous.wag-p.wag)<.18);
      assert.ok(Math.abs(previous.tilt-p.tilt)<.01);
      previous=p;
    }
    assert.ok(Math.abs(previous.tilt)+Math.abs(previous.nod)+Math.abs(previous.wag)<.002);
  }
  assert.ok(response(.5,true).nod>response(.5,false).nod);
});
test('status describes each dog, including hidden and sleeping dogs',()=>{
  const game={lead:'狗-1',phase:'carry'};
  assert.equal(dogStatus({id:'狗-1'},game),'把球叼回來');
  assert.equal(dogStatus({id:'狗-2',sofa:'sleep'},game),'在沙發上小睡');
  assert.equal(dogStatus(null,game,true),'目前不在場');
  assert.equal(dogStatus({id:'狗-2',state:'walk'},game),'走動中');
});
test('real dog play emits recall only for dogs whose routes started',()=>{
  const prior=globalThis.dispatchEvent,events=[];
  globalThis.dispatchEvent=e=>events.push(e.detail);
  try{
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const brain=makeDogBrain(m,m.furniture),game=createDogPlay();
    assert.ok(game.start(brain,null,'call',()=>true,'狗-2'));
    assert.deepEqual(events.at(-1).recall,['狗-2']);
    assert.ok(game.start(brain,null,'call'));
    assert.deepEqual([...events.at(-1).recall].sort(),['狗-1','狗-2']);
    events.length=0;
    brain.playMove=()=>false;
    assert.equal(game.start(brain,null,'call'),false);assert.equal(events.length,0);
  }finally{globalThis.dispatchEvent=prior;}
});
