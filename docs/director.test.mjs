import test from 'node:test';
import assert from 'node:assert/strict';
import {createDirectorState,validateDirectorList,DIRECTOR_LIMIT} from './director_state.js';
import {readFileSync} from 'node:fs';
import {createPlans} from './activity_plan.js';
const first={text:'看電視',shot:'family',dwell:5},second={text:'看書',shot:'owner',dwell:10};

test('director uses ordered shots, pauses without issuing another action and can play after completion',()=>{
  const seen=[],p=createDirectorState(a=>seen.push(a));
  assert.equal(p.play(),false);
  p.add(first);p.add(second);p.play();p.tick(4);p.pause();p.tick(30);
  assert.equal(p.state,'paused');assert.deepEqual(seen,[first]);
  p.play();assert.equal(p.tick(1),'next');assert.equal(p.tick(10),'finished');
  assert.deepEqual(seen,[first,second]);
  p.play();assert.deepEqual(seen,[first,second,first]);
});
test('replay returns to shot one and editing cannot remove an active shot',()=>{
  const calls=[],p=createDirectorState(a=>calls.push(a.text));
  p.add(first);p.add(second);p.play();p.tick(5);
  assert.equal(p.remove(1),false);p.pause();p.replay();
  assert.deepEqual(calls,['看電視','看書','看電視']);
  p.stop();p.remove(1);p.remove(0);assert.equal(p.replay(),false);p.tick(100);
});
test('refused camera or activity leaves the sequence editable with no pending actions',()=>{
  const p=createDirectorState((a,i)=>i===0);
  p.add(first);p.add(second);p.play();assert.equal(p.tick(5),'failed');
  assert.equal(p.state,'editing');assert.equal(p.index,0);assert.equal(p.remove(1),true);
});
test('dwell starts only after the requested owner activity begins; timeout skips to the next cue',()=>{
  const ticket={state:'running'},seen=[],p=createDirectorState(item=>{
    seen.push(item.text);return item.text==='看電視'?{waitFor:'tv',ticket}:true;
  });
  p.add(first);p.add(second);p.play();
  assert.equal(p.tick(20,null),'waiting');assert.equal(p.tick(24,null),'waiting');
  assert.equal(p.tick(1,{id:'tv'}),'started');assert.equal(p.tick(4,{id:'tv'}),undefined);
  assert.equal(p.tick(1,{id:'tv'}),'next');assert.equal(p.tick(10,{id:'read'}),'finished');
  assert.deepEqual(seen,['看電視','看書']);
  const timed=createDirectorState(item=>item.text==='看電視'?{waitFor:'tv',ticket:{state:'running'}}:true);
  timed.add(first);timed.add(second);timed.play();
  assert.equal(timed.tick(45,null),'timeout-next');assert.equal(timed.tick(10,{id:'read'}),'finished');
});
test('director list validation rejects corrupt entries and caps saved cues',()=>{
  const actions=[{text:'看電視',zh:'看電視'},{text:'澆花',zh:'陽台澆花'}],shots=new Map([['family','全家'],['owner','主人']]);
  const valid=validateDirectorList([first,{...first,shot:'bad'},{...second,dwell:999},null],actions,shots);
  assert.deepEqual(valid,[{text:'看電視',shot:'family',dwell:5,label:'看電視・全家'}]);
  assert.deepEqual(validateDirectorList(Array.from({length:DIRECTOR_LIMIT+1},()=>first),actions,shots),[]);
  const src=readFileSync(new URL('./director.js',import.meta.url),'utf8');
  assert.match(src,/data-editor/);assert.doesNotMatch(src,/running section\{display:none/);
  assert.match(src,/running \[data-editor\]\{display:none\}/);assert.match(src,/data-clear/);
});

test('a later scene of one activity can start its dwell, not the approach',()=>{
  const p=createDirectorState(()=>({waitFor:['brew','coffee']}));
  p.add(first);p.play();
  assert.equal(p.tick(12,{id:'read'}),'waiting');
  assert.equal(p.tick(1,{id:'coffee'}),'started');
  assert.equal(p.tick(5,{id:'coffee'}),'finished');
  const src=readFileSync(new URL('./director.js',import.meta.url),'utf8');
  assert.match(src,/<div data-editor>/);
  assert.doesNotMatch(src,/<section/);
});
test('停 or 取消 ends the playback instead of going on to the next shot',()=>{
  const ticket={state:'running'},seen=[],p=createDirectorState(item=>{seen.push(item.text);return {waitFor:'tv',ticket};});
  p.add(first);p.add(second);p.play();p.tick(1,null);
  ticket.state='cancel';
  assert.equal(p.tick(1,null),'cancelled');
  assert.equal(p.state,'editing');p.tick(100,null);assert.deepEqual(seen,['看電視']);
});

test('a command during the playback ends it and says so; its own cue does not',()=>{
  const src=readFileSync(new URL('./director.js',import.meta.url),'utf8');
  assert.match(src,/cueing=true;[\s\S]{0,40}cue=cueShot\(action,ctx\);\}finally\{cueing=false;\}/);
  assert.match(src,/addEventListener\?\.\('home3d:order',\(\)=>\{if\(!cueing&&[^\n]*ended\('收到你的指令，導演播放已結束'\)/);
  // Every new command sends that order, also one that only switches a light.
  const heard=[],was=globalThis.dispatchEvent;
  globalThis.dispatchEvent=e=>heard.push(e.type);
  try{
    const plans=createPlans({fpv:{holdLife(){}},companion:{handle:()=>null}},{every:()=>1,stopEvery(){}});
    for(const kind of ['drink','on'])plans.go([{kind,label:kind}]);
  }finally{globalThis.dispatchEvent=was;}
  assert.equal(heard.filter(type=>type==='home3d:order').length,2);
});
