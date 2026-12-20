import test from 'node:test';
import assert from 'node:assert/strict';
import {understand,createCompanion} from './companion.js';
import {runPlan} from './nl_actions.js';
import {homeHints} from './companion_home.js';
import {createTvState} from './living_tv.js';
import {createCurtainState} from './living_curtain.js';

for(const [kind,value,phrases] of [
  ['power',1,'開電視|打開電視|請幫我打開客廳的電視|把電視打開|電視開機|開啟電視的電源|Turn on the TV|switch the television on|TV on'],
  ['power',0,'關電視|關掉電視機|把客廳電視關掉|電視關機|關閉電視電源|turn the tv off|power off the television|TV off'],
  ['curtain',1,'打開窗簾|把窗簾拉開|拉開客廳的窗簾|pull back the curtains|draw back the drapes|open the living room curtains'],
  ['curtain',0,'拉上窗簾|關窗簾|把窗簾拉起來|窗簾拉好|draw the curtains|Close the curtains|pull the curtains shut'],
  ['curtain',.5,'窗簾半開|把窗簾拉開一半|半開窗簾|open the curtains halfway|half-open the curtains'],
  ['on',1,'開燈|把燈打開|開啟室內燈|打開所有的燈|Lights on|turn on the indoor lights'],
  ['off',0,'關燈|熄燈|把燈關掉|把室內燈光關閉|turn the lights off|switch off the lights']
]){
  for(const phrase of phrases.split('|'))test(phrase,()=>{
    const s=understand(phrase).steps?.[0];assert.equal(s?.kind,kind);assert.equal(s.value,value);
  });
}
test('clarifying a device preserves the rest of the chain',()=>{
  const result=understand('先開電視再拉窗簾再關燈');
  assert.equal(result.options.length,3);
  assert.deepEqual(understand(result.options[1]).steps.map(s=>s.value),[1,.5,0]);
  assert.equal(understand('開關電視').options.length,2);
  assert.equal(understand('watch TV').steps[0].kind,'tv');
  assert.ok(homeHints('curt').includes('Close the curtains'));
  for(const input of ['不要關電視','別拉上窗簾','do not switch off the lights','turn on the tv then do not close the curtains'])assert.ok(!understand(input).steps);
});
function setup(t){
  t.mock.timers.enable({apis:['setTimeout']});
  const tv=createTvState({on:false}),c=createCurtainState(),lamps=[];
  const ctx={companion:createCompanion(),allowed:()=>true,fpv:{},tv,
    curtain:{state:c,mesh:{parent:{visible:true}},setPosition:v=>c.setFraction(v)},solar:s=>lamps.push(s.kind)};
  return {ctx,tv,c,lamps,go:s=>runPlan(understand(s).steps,ctx),advance:n=>{
    for(let i=0;i<n;i++){tv.step(.04);c.step(.04);t.mock.timers.tick(40);}
  }};
}
test('chain waits for both fades and repeated on never toggles off',t=>{
  const {go,advance,tv,c,lamps}=setup(t);
  const run=go('打開電視再拉上窗簾再開燈');
  advance(12);assert.ok(tv.level>0&&tv.level<1);assert.equal(c.target,1);
  advance(22);assert.ok(c.moving);assert.deepEqual(lamps,[]);
  advance(60);assert.equal(run.ticket.state,'done');assert.deepEqual(lamps,['on']);
  assert.equal(go('TV on').ticket.state,'done');assert.ok(tv.on);
  assert.equal(go('拉上窗簾').ticket.state,'done');assert.equal(c.value,0);
});
test('cancel restores prior setting through easing, manual changes win',t=>{
  const {go,advance,c,lamps}=setup(t);
  const run=go('拉上窗簾再關燈');advance(15);run();
  assert.equal(c.target,1);assert.ok(c.moving);advance(50);assert.equal(c.value,1);
  const next=go('窗簾半開再關燈');advance(8);c.setOpen(false);advance(60);
  assert.equal(next.ticket.state,'fail');assert.equal(c.value,0);assert.deepEqual(lamps,[]);
});
test('no false success for missing controls, hidden curtains or routine ownership',t=>{
  const {ctx,go}=setup(t);
  ctx.fpv.ownerActivity={id:'sleep'};assert.equal(go('TV on').ticket.state,'fail');
  ctx.curtain.mesh=null;assert.equal(go('拉開窗簾').ticket.state,'fail');
  ctx.tv=null;assert.equal(go('TV off').ticket.state,'fail');
});
test('follow-ups operate on the last device and never guess after unrelated commands',()=>{
  const first=understand('開電視').steps;
  assert.equal(understand('把它關掉',null,first).steps[0].kind,'power');
  assert.deepEqual(understand('turn on the lights then turn them off').steps.map(s=>s.kind),['on','off']);
  assert.deepEqual(understand('窗簾拉上再開一半').steps.map(s=>s.value),[0,.5]);
  assert.deepEqual(understand('close the curtains then open them halfway').steps.map(s=>s.value),[0,.5]);
  assert.ok(understand('turn it off',null,understand('Maggie').steps).error);
  assert.ok(understand('把它關掉').error);
  const options=understand('拉開窗簾再窗簾').options;
  assert.deepEqual(understand(options[2]).steps.map(s=>s.value),[1,0]);
});
