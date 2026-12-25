import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMealVoice, mealVoicePhase} from './dog_meal_voice.js';
import {makeDogBrain} from './dog_brain.js';

const dog = {id:'狗-1',state:'sit',speed:0,x:0,y:0,heading:0};
test('preparation, bowl down, watching, eating and interruption stop scheduled voices',()=>{
  const events=[], tick=createMealVoice(e=>events.push(e));
  const feed={id:'feed',t:2,weight:1,x:20,y:0};
  tick(.1,feed,dog);
  assert.deepEqual(events.map(e=>e.kind),['stop','hungry']);
  tick(2.8,feed,dog); tick(2.8,feed,dog);
  assert.equal(events.at(-1).double,true);
  tick(.1,{...feed,t:11},dog);
  assert.deepEqual(events.slice(-2).map(e=>e.kind),['stop','whine']);
  const n=events.length;
  tick(7.9,{...feed,t:12},dog);
  assert.equal(events.length,n);
  tick(.2,{...feed,t:12},dog);
  assert.equal(events.at(-1).kind,'whine');
  for(const [owner,d] of [[feed,{...dog,interrupted:true}],[{...feed,t:11},{...dog,state:'eat'}],
    [{id:'eat',x:20,y:0},{...dog,heading:Math.PI}],[null,dog]]) {
    tick(.1,owner,d);
    assert.equal(events.at(-1).kind,'stop');
    tick(.1,{id:'eat',x:20,y:0},dog);
  }
  assert.equal(mealVoicePhase({id:'eat',x:20,y:0},dog),'whine');
  assert.equal(mealVoicePhase(feed,{...dog,id:'狗-2'}),null);
});

test('real dog brain emits meal transitions and cancels when owner leaves',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const oldEvent=globalThis.CustomEvent, oldDispatch=globalThis.dispatchEvent, events=[];
  globalThis.CustomEvent=class {constructor(type,{detail}){this.type=type;this.detail=detail}};
  globalThis.dispatchEvent=e=>{if(e.type==='home3d:dog-meal-voice')events.push(e.detail.kind)};
  try {
    const brain=makeDogBrain(m,structuredClone(m.furniture));
    const owner={id:'feed',t:2,weight:1};
    const room={life:true,needs:true,ownerActivity:owner};
    brain.setLivingRoom(room);
    brain.update(.1);
    assert.deepEqual(events,['stop','hungry']);
    room.ownerActivity=null;
    brain.update(.1);
    assert.equal(events.at(-1),'stop');
  } finally {
    if(oldEvent===undefined)delete globalThis.CustomEvent;else globalThis.CustomEvent=oldEvent;
    if(oldDispatch===undefined)delete globalThis.dispatchEvent;else globalThis.dispatchEvent=oldDispatch;
  }
});
