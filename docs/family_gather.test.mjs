import test from 'node:test';
import assert from 'node:assert/strict';
import {gather,refusal,frameLater} from './family_gather.js';
import {coming,feeding,whereText} from './camera_hint.js';

const NOON=Date.parse('2026-12-24T11:00:00+08:00');
const fpv=(extra={})=>({active:true,displayPoint:{x:0,y:0},roomOf:p=>p.x<500?'客廳':'廚房',ownerActivity:null,workoutState:null,...extra});
function brain(poses){
  const moves=[], tokens=new Map(), ends=[];
  return {moves,ends,poses,playPoint:p=>p,playMove(id,p,v,token){moves.push({id,p});tokens.set(id,token);return true;},
    ownsMove:t=>[...tokens.values()].includes(t),playTrick(id){const t={};tokens.set(id,t);return t;},playEnd:t=>ends.push(t)};
}

test('one tap calls the dog in another room, not the one already with him, and she sits when there',()=>{
  const b=brain([{id:'狗-1',x:700,y:0,state:'stand'},{id:'狗-2',x:80,y:0,state:'sit'}]), queue=[];
  assert.deepEqual(gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later:f=>queue.push(f)}),['狗-1']);
  const {p}=b.moves[0];
  assert.ok(Math.hypot(p.x,p.y)<150&&Math.hypot(p.x,p.y)>45);
  assert.equal(whereText([{id:'狗-1'}],()=>'廚房'),'瑪吉過來中');
  b.poses[0].playArrived=true;queue.shift()();
  assert.equal(coming.size,0);
  queue.shift()();assert.equal(b.ends.length,0,'she stays by him');
  for(let i=0;i<200&&queue.length;i++)queue.shift()();
  assert.equal(b.ends.length,1,'free after three minutes');
});

test('a dog at her bowl is left to finish, then called while 全家 is still chosen',()=>{
  const b=brain([{id:'狗-1',x:700,y:0,state:'eat'}]), queue=[];
  assert.deepEqual(gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later:f=>queue.push(f)}),[]);
  assert.equal(whereText([{id:'狗-1'}],()=>'餐廳'),'瑪吉吃完就來');
  queue.shift()();assert.equal(b.moves.length,0);
  b.poses[0].state='stand';queue.shift()();coming.delete('狗-2');
  assert.equal(b.moves[0].id,'狗-1');
  assert.equal(feeding.size,0);
  coming.clear();
});

test('two dogs are not sent to one spot',()=>{
  const b=brain([{id:'狗-1',x:700,y:0,state:'stand'},{id:'狗-2',x:720,y:40,state:'stand'}]);
  gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later(){}});
  const [a,c]=b.moves.map(m=>m.p);
  assert.ok(Math.hypot(a.x-c.x,a.y-c.y)>=50);
  coming.clear();
});

test('he moves on while she is coming: she is called to the new room',()=>{
  const b=brain([{id:'狗-1',x:100,y:900,state:'stand'}]), queue=[], him=fpv();
  him.roomOf=p=>p.y>500?'臥室':p.x<500?'客廳':'廚房';
  gather({brain:()=>b,fpv:him,play:{game:{}},now:NOON,later:f=>queue.push(f)});
  him.displayPoint={x:700,y:0};
  queue.shift()();queue.shift()();
  assert.equal(b.moves.length,2);
  assert.ok(b.moves[1].p.x>600);
  coming.clear();
});

test('nobody is called at his meal, in a game or on a walk',()=>{
  const b=brain([{id:'狗-1',x:700,y:0,state:'stand'},{id:'狗-2',x:700,y:50,state:'rest'}]);
  const go=extra=>gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later(){},...extra});
  assert.deepEqual(go({play:{game:{phase:'throw'}}}),[]);
  assert.deepEqual(go({walking:true}),[]);
  assert.deepEqual(go({fpv:fpv({ownerActivity:{id:'feed'}})}),[]);
  assert.equal(b.moves.length,0);
  assert.deepEqual(go({}),['狗-1'],'a resting dog is left asleep');
  assert.equal(whereText([{id:'狗-2'}],()=>'客廳'),'莎拉睡著了');
  coming.clear();
});

test('in the night the tap wakes her and calls her too (owner 12/25)',()=>{
  for(const at of ['22:30','02:00']){
    const b=brain([{id:'狗-1',x:700,y:0,state:'rest'},{id:'狗-2',x:700,y:50,state:'rest'}]);
    assert.deepEqual(gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:Date.parse('2026-12-25T'+at+':00+08:00'),later(){}}),['狗-1','狗-2'],at);
    coming.clear();
  }
});

test('the wait runs on the frames that move the dogs, not on the wall clock',()=>{
  const frames=[]; let done=0, t=0;
  frameLater(()=>done++,1000,f=>frames.push(f));
  const step=ms=>frames.shift()(t+=ms);
  step(0);step(60000);
  assert.equal(done,0,'a page that was hidden for a minute has moved the dog 0.1 s');
  for(let i=0;i<9;i++)step(100);
  assert.equal(done,1);
});

test('a call dropped with no command in its place is made again; a newer command is left alone',()=>{
  for(const playing of [false,true]){
    const b=brain([{id:'狗-1',x:700,y:0,state:'stand'}]), queue=[];
    b.isPlaying=()=>playing;
    gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later:f=>queue.push(f)});
    coming.clear();b.ownsMove=()=>false;
    queue.shift()();
    assert.equal(queue.length,playing?0:1);
    coming.clear();
  }
});

test('she cannot walk there: the hint says so',()=>{
  const b=brain([{id:'狗-1',x:700,y:0,state:'stand'}]), queue=[];
  gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later:f=>queue.push(f)});
  for(let i=0;i<200&&queue.length;i++)queue.shift()();
  assert.equal(whereText([{id:'狗-1'}],()=>'廚房'),'瑪吉走不過來');
  coming.clear();
});

test('a call that ends at a meal hour, or in a walk, leaves no 「吃完就來」 behind',()=>{
  const b=brain([{id:'狗-1',x:700,y:0,state:'eat'}]), queue=[];
  gather({brain:()=>b,fpv:fpv(),play:{game:{}},now:NOON,later:f=>queue.push(f)});
  assert.ok(feeding.has('狗-1'));
  b.poses[0].state='stand';
  gather({brain:()=>b,fpv:fpv({ownerActivity:{id:'feed'}}),play:{game:{}},now:NOON,later(){}});   // the meal is put down
  assert.equal(feeding.size,0);
  assert.equal(whereText([{id:'狗-1'}],()=>'餐廳'),'瑪吉在餐廳');
});
