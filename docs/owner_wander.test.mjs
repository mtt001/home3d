import test from 'node:test';
import assert from 'node:assert/strict';
import {createWander,choices,installIdleLife,IDLE_START} from './owner_wander.js';
import {createLife,storyAt} from './owner_life.js';

const at=(h,m=0)=>Date.UTC(2026,11,23,h-8,m);
function dom(){
  const handlers={};
  globalThis.window={addEventListener:(k,f)=>handlers[k]=f};
  globalThis.document={createElement:()=>({style:{}})};
  return handlers;
}
test('he starts after three minutes without a command',()=>{
  dom();
  const life=createLife({host:{append(){},dataset:{}},select:()=>[20,'tv','TV'],begin:id=>({id}),stop(){}});
  for(let i=0;i<IDLE_START-1;i++)life.tick(1,true,false);
  assert.equal(life.active,false);
  life.tick(1,true,false);assert.equal(life.active,true);
});
test('a dog asking him to play does not restart the three minutes, it only holds the start',()=>{
  dom();
  const life=createLife({host:{append(){},dataset:{}},select:()=>[20,'tv','TV'],begin:id=>({id}),stop(){}});
  for(let i=0;i<IDLE_START+20;i++)life.tick(1,i%20<5||i>=IDLE_START-5?'wait':true,false);
  assert.equal(life.active,false);
  life.tick(1,true,false);assert.equal(life.active,true);
});
test('by day he goes through TV, iPad, coffee, reading, a workout and the dogs, never the same twice running',()=>{
  let now=at(10),seen=[],busy=0;
  const job=id=>({start(){busy=30;return true;},busy:()=>busy-->0,stop(){busy=0;}});
  const w=createWander({select:storyAt,clock:()=>now,run:{workout:job(),play:job()}});
  w.begin();
  assert.equal(w.item.id,storyAt(now)[1],'the timetable leads');
  for(let i=0;i<9000;i++){
    now+=1000;const id=w.item.id;if(seen.at(-1)!==id)seen.push(id);
    w.tick(1,{ready:true,doing:true});
    if(seen.length>14)break;
  }
  for(const id of ['tv','pad','coffee','read','workout','play'])assert.ok(seen.includes(id),id+' in '+seen);
});
test('no workout and no ball game from 21:00 to 7:00, and at night he sleeps',()=>{
  for(const h of [21,21.5,22,6.5])assert.ok(choices(h).every(c=>!c.kind),h);
  for(const h of [23,2,5.5])assert.deepEqual(choices(h),[]);
  let now=at(1);
  const w=createWander({select:storyAt,clock:()=>now});
  w.begin();
  for(let i=0;i<2000;i++){now+=1000;w.tick(1,{ready:true,doing:true});assert.equal(w.item.id,'sleep');}
});
test('a new entry of the timetable takes over: the dogs get their dinner at 18:00',()=>{
  let now=at(17,50);
  const w=createWander({select:storyAt,clock:()=>now});
  w.begin();
  for(let i=0;i<620;i++){now+=1000;w.tick(1,{ready:true,doing:true});}
  assert.equal(w.item.id,'feed');
});
test('a tap ends it; a scene he was asked for holds three minutes, then he goes on with something else',()=>{
  const on=dom(),realNow=Date.now;
  let now=at(20);
  const wander=createWander({select:storyAt,clock:()=>now});
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>now,wander,begin:id=>({id}),stop(){}});
  life.toggle();life.tick(1,true,false);assert.ok(wander.on);
  on.pointerdown({type:'pointerdown',target:{closest:()=>null}});
  assert.equal(wander.on,false);assert.equal(life.active,false);
  assert.ok(life.ask('desk'));
  for(let i=0;i<170;i++){now+=1000;life.tick(1,true,false);}
  assert.equal(life.activity?.id,'desk');assert.equal(wander.on,false);
  for(let i=0;i<30;i++){now+=1000;life.tick(1,true,false);wander.tick(1,{doing:true,ready:false});}
  assert.ok(wander.on);assert.notEqual(life.activity?.id,'desk');
});
test('scenes that cannot be reached are skipped, and he gives up after a few',()=>{
  dom();
  const wander=createWander({select:storyAt,clock:()=>at(10)});
  let tried=0;
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>at(10),wander,begin(){tried++;return null;},stop(){}});
  life.toggle();
  for(let i=0;i<60;i++)life.tick(1,true,false);
  assert.ok(tried>2&&tried<8,tried);assert.equal(wander.on,false);
});
test('the overview opens life mode after three quiet minutes, not while something is open',()=>{
  let now=0,tick,ready=true,opened=0;const on={};
  installIdleLife({ready:()=>ready,open:()=>opened++,target:{addEventListener:(k,f)=>on[k]=f},every:f=>tick=f,now:()=>now});
  const run=s=>{for(let i=0;i<s;i++){now+=1000;tick();}};
  run(170);on.pointerdown();run(170);assert.equal(opened,0);
  on['home3d:command']();run(100);ready=false;run(100);ready=true;run(170);assert.equal(opened,0);
  run(15);assert.equal(opened,1);
});
