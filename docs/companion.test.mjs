import test from 'node:test';
import assert from 'node:assert/strict';
import {understand,idea,speak,createCompanion} from './companion.js';
import {runPlan} from './nl_actions.js';
import {command} from './command_feedback.js';
test('bilingual followups and chains retain subject and original intent',()=>{
  const first=understand('瑪吉過來').steps;
  assert.equal(first[0].dog,0);
  assert.equal(understand('換莎拉',null,first).steps[0].label,'莎拉 → 叫過來');
  assert.equal(understand('再一次',null,first).steps[0].dog,0);
  assert.deepEqual(understand('Maggie then switch to Sara then again').steps.map(s=>s.dog),[0,1,1]);
  assert.deepEqual(understand('先把燈調暗一點再大家去散步').steps.map(s=>s.kind),['dim','walk']);
  assert.equal(understand('今天做什麼運動？').steps[0].kind,'idea');
  assert.equal(understand("what's today's workout?").steps[0].kind,'idea');
  for(const s of ['散步','去散步吧','出門散步','一起散步','遛狗','帶狗去散步','帶瑪吉和莎拉去散步','我們去散步','go for a walk'])assert.deepEqual(understand(s).steps?.map(x=>x.kind),['walk'],s);
  for(const s of ['again','換莎拉','不要散步','別去散步','散步路線在哪','walk the dogs then lights off','dim lights then'])assert.ok(understand(s).error);
  assert.notEqual(idea(1,true),idea(2,true));
});
test('speak never submits to remote or missing voices',()=>{
  const sent=[],voices=[{lang:'zh-TW',localService:false}],api={getVoices:()=>voices,speak:u=>sent.push(u)};
  assert.equal(speak(api,class {},'好',false),false);
  voices.push({lang:'zh-TW',localService:true});
  assert.ok(speak(api,class {},'好',false));
  assert.equal(sent.length,1);assert.equal(sent[0].voice,voices[1]);
  assert.equal(speak(api,class {},'yes',true),false);
});
test('name engages only selected dog and invokes recall',()=>{
  const companion=createCompanion(),ctx={companion,allowed:()=>true,fpv:{},play:{runCommand:(kind,id)=>command(id,kind,t=>t.done())}};
  const run=runPlan(understand('Sara').steps,ctx);
  assert.equal(run.ticket.key,'狗-2');assert.equal(run.ticket.label,'call');
  assert.ok(companion.attention('狗-2'));assert.ok(!companion.attention('狗-1'));
});
test('light eases, saturates and restores',()=>{
  const c=createCompanion();
  for(let i=0;i<6;i++)c.handle({kind:'dim',label:'dim'});
  assert.ok(c.light(.016)<.06);assert.equal(c.light(5),.8);
  c.handle({kind:'on'});assert.equal(c.light(5),0);
});
test('walk waits for real departure, fails closed and supports cancellation',async()=>{
  const ctx={companion:createCompanion(),allowed:()=>true,fpv:{},walk:async()=>true};
  const go=()=>runPlan(understand('大家去散步').steps,ctx);
  const a=go();await Promise.resolve();assert.equal(a.ticket.state,'done');
  const b=go();b();await Promise.resolve();assert.equal(b.ticket.state,'cancel');
  ctx.walk=async()=>false;const c=go();await Promise.resolve();assert.equal(c.ticket.state,'fail');
});

test('a family walk starts from inside the home, and he goes back in if it cannot start',async()=>{
  const calls=[],fpv={active:true,setActive(on){this.active=on;calls.push('active '+on);},openLife(){this.active=true;calls.push('life');}};
  const ctx={companion:createCompanion(),allowed:()=>true,fpv,walk:async()=>{calls.push('walk '+fpv.active);return true;}};
  const go=()=>runPlan(understand('大家去散步').steps,ctx),settle=()=>new Promise(r=>setTimeout(r));
  const a=go();await settle();
  assert.equal(a.ticket.state,'done');assert.deepEqual(calls,['active false','walk false']);
  fpv.active=true;calls.length=0;ctx.walk=async()=>false;
  const b=go();await settle();
  assert.equal(b.ticket.state,'fail');assert.deepEqual(calls,['active false','life']);
});

test('a walk begun indoors ends back in life mode, unless the owner has chosen a view since',async()=>{
  const calls=[],fpv={active:true,setActive(on){this.active=on;},openLife(){if(this.active)return false;this.active=true;calls.push('life');return true;}};
  let ended;
  const ctx={companion:createCompanion(),allowed:()=>true,fpv,walk:async(t,{onEnd})=>{ended=onEnd;return true;}};
  const go=async()=>{runPlan(understand('大家去散步').steps,ctx);await new Promise(r=>setTimeout(r));};
  await go();assert.deepEqual(calls,[],'the walk itself stays outdoors');
  ended();assert.deepEqual(calls,['life']);assert.equal(fpv.active,true);
  calls.length=0;await go();fpv.active=true;ended();assert.deepEqual(calls,[],'already indoors again: left as he chose');
  fpv.active=false;await go();ended();assert.deepEqual(calls,[]);assert.equal(fpv.active,false,'an overview start returns to the overview');
});
