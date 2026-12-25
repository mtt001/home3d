import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMealVoice, mealVoicePhase} from './dog_meal_voice.js';
import {makeDogBrain} from './dog_brain.js';
import {createNav} from './fpv_nav.js';
import {station} from './owner_life.js';

const dog = {id:'狗-1',state:'sit',speed:0,x:0,y:0,heading:0,mealWaiting:true};
const feed = {id:'feed',t:2,weight:1,x:20,y:0};
test('global cooldown survives interruptions and repeats, with a soft start',()=>{
  const events=[], tick=createMealVoice(e=>events.push(e));
  const sounds=()=>events.filter(e=>e.kind!=='stop').map(e=>e.kind);
  tick(.1,feed,dog);
  tick(2,null,dog); tick(.1,feed,dog);
  tick(5.7,feed,dog);
  assert.deepEqual(sounds(),['whine']);
  tick(.2,feed,dog);
  assert.deepEqual(sounds(),['whine','whine']);
  tick(8,feed,dog);
  assert.deepEqual(sounds(),['whine','whine','hungry']);
  tick(8,{...feed,t:11},dog);
  assert.deepEqual(sounds(),['whine','whine','hungry','whine']);
  tick(8,{...feed,t:11},dog);
  assert.equal(sounds().at(-1),'whine');
  for(const d of [{...dog,interrupted:true},{...dog,state:'eat'}, {...dog,visible:false},{...dog,id:'狗-2'}])
    assert.equal(mealVoicePhase(feed,d),null);
  assert.equal(mealVoicePhase({...feed,id:'bowls'},{...dog,heading:Math.PI}),null);
  assert.equal(mealVoicePhase({...feed,id:'eat'},dog),'waiting');
  assert.equal(mealVoicePhase({...feed,t:11},{...dog,mealWaiting:false}),null);
  tick(.1,null,dog);assert.equal(events.at(-1).kind,'stop');
});

test('real brain carries the feed pose through arrival, bowl landing and interruption',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(m,()=>m.furniture), meal=station('feed',m.furniture,nav,nav.spawn());
  const owner={id:'feed',...meal.end,yaw:meal.yaw,t:2,weight:1};
  const room={life:true,needs:true,ownerActivity:owner};
  const oldEvent=globalThis.CustomEvent, oldDispatch=globalThis.dispatchEvent, events=[];
  globalThis.CustomEvent=class {constructor(type,{detail}){this.type=type;this.detail=detail}};
  globalThis.dispatchEvent=e=>{if(e.type==='home3d:dog-meal-voice')events.push(e.detail.kind)};
  try {
    const brain=makeDogBrain(m,structuredClone(m.furniture));
    brain.setLivingRoom(room);
    for(let i=0;i<1200&&!events.includes('whine');i++)brain.update(.1);
    assert.equal(brain.poses.find(p=>p.id==='狗-1')?.id,'狗-1');
    assert.ok(events.includes('whine'),JSON.stringify(events));
    owner.t=11.2;
    for(let i=0;i<150;i++)brain.update(.1);
    assert.equal(brain.poses.find(p=>p.id==='狗-1').state,'eat');
    assert.equal(events.at(-1),'stop');
    room.ownerActivity=null;brain.update(.1);
    assert.equal(events.at(-1),'stop');
  } finally {
    if(oldEvent===undefined)delete globalThis.CustomEvent;else globalThis.CustomEvent=oldEvent;
    if(oldDispatch===undefined)delete globalThis.dispatchEvent;else globalThis.dispatchEvent=oldDispatch;
  }
});
