import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS,AREAS} from './avatar_exercise.js';
import {createAfterSet,afterSteps,lifeSteps} from './after_set.js';
import {createLife} from './owner_life.js';
import {parse} from './nl_grammar.js';
import {understand} from './companion.js';
import {towelBeat,dailyStation,DAILY} from './life_daily.js';

const begin=id=>{const ex=createExercise({routine:FITNESS,coached:true});ex.start();if(id)ex.goTo(id);return ex;};
const run=(ex,seconds)=>{let s;for(let i=0;i<seconds*20;i++)s=ex.update(.05);return s;};

test('every area is 4-6 existing moves, 4-6 minutes, done once',()=>{
  for(const [key,{moves}] of Object.entries(AREAS)){
    assert.ok(moves.length>=4&&moves.length<=6,key);
    assert.equal(new Set(moves.map(m=>m.id)).size,moves.length,key);
    const ex=begin(key==='stretch'?'stretch-area-set':key+'-set');
    let t=0,done=null;
    while(ex.running&&t<420){done=ex.update(.05).done??done;t+=.05;}
    assert.equal(done,key);
    assert.ok(t>240&&t<360,key+' '+t);
  }
});

test('ending a set by hand is not a finished set',()=>{
  const ex=begin('legs-set');run(ex,5);ex.stop();
  const s=run(ex,15);
  assert.equal(ex.running,false);
  assert.ok(!s.done);
});

test('slow, normal and replay work on any item, the 180 beat is never slowed',()=>{
  const ex=begin('legs-set');assert.ok(run(ex,12).count>2);
  assert.ok(ex.coach('slow'));assert.equal(ex.state.playback.rate,.5);
  assert.ok(ex.coach('slow'));assert.equal(ex.state.playback.rate,.5);
  assert.ok(ex.coach('normal'));assert.equal(ex.state.playback.rate,1);
  assert.ok(ex.coach('repeat'));
  assert.ok(run(ex,.2).count<=1,'starts again');
  ex.goTo('jog-set');run(ex,3);
  assert.equal(ex.coach('slow'),false);
  assert.equal(ex.state.playback.rate,1);
  const course=begin('course-1');run(course,30);
  assert.ok(course.coach('slow'));
  const before=course.state.course.remaining;
  run(course,20);assert.ok(course.coach('repeat'));
  assert.ok(run(course,1).course.remaining>before-12);
});

test('spoken commands, typed Chinese',()=>{
  const one=t=>understand(t).steps?.map(s=>[s.kind,s.value]);
  for(const [say,value] of [['慢一點','slow'],['慢動作','slow'],['正常速度','normal'],['再做一次','repeat'],['再看一次','repeat']])
    assert.deepEqual(one(say),[['coach',value]],say);
  for(const [say,value] of [['練腿','legs'],['練核心','core'],['練上半身','upper'],['放鬆肩頸','neck']]){
    assert.deepEqual(one(say),[['area',value]],say);
    assert.deepEqual(parse(say).steps.map(s=>s.value),[value],say);
  }
});

test('after a set: towel, water, a dog; each can be skipped; a command ends it; no dog at night',()=>{
  assert.deepEqual(afterSteps(10),['towel','drink','pet']);
  for(const h of [21,23,3])assert.deepEqual(afterSteps(h),['towel','drink']);
  const log=[];let busy=true;
  const after=createAfterSet({clock:()=>Date.UTC(2026,11,24,2),doc:null,run:{
    start:s=>{log.push('start '+s);return true;},busy:()=>busy,stop:s=>log.push('stop '+s)}});
  after.begin();assert.equal(after.step,'towel');
  after.skip();assert.equal(after.step,'drink');
  busy=false;after.tick(2);assert.equal(after.step,'pet');
  after.cancel();assert.equal(after.step,null);
  after.tick(100);
  assert.deepEqual(log,['start towel','stop towel','start drink','start pet']);
});

test('the towel is wiped where he stands',()=>{
  const at=dailyStation('towel',[],null,{x:100,y:200,yaw:1});
  assert.deepEqual([at.end,at.path.length,at.yaw],[{x:100,y:200},0,1]);
  assert.equal(towelBeat(0).up,0);assert.equal(towelBeat(3).up,1);assert.equal(towelBeat(DAILY.towel.lasts).up,0);
});

// His own routine, without a page: every scene is where he stands.
function routine(clock){
  const saved={window:globalThis.window,document:globalThis.document};
  globalThis.document={createElement:()=>({style:{},dataset:{}})};
  globalThis.window={addEventListener(){}};
  const life=createLife({host:{dataset:{},append(){}},clock,begin:id=>({id,path:[],end:{x:0,y:0},yaw:0}),stop(){}});
  Object.assign(globalThis,saved);
  return life;
}

test('a tap on the floor (or a seat) during 運動後 ends it: no next step takes him back',()=>{
  const clock=()=>Date.UTC(2026,11,24,2),life=routine(clock),asked=[];
  const after=createAfterSet({clock,doc:null,run:{...lifeSteps(life),start:s=>(asked.push(s),life.ask(s)),stop(){}}});
  after.begin();
  for(let i=0;i<180;i++){life.tick(1/60,true,false);after.tick(1/60);}
  assert.equal(after.step,'towel');
  life.cancel();   // what tapScene and sitAt do
  for(let i=0;i<120;i++){life.tick(1/60,false,true);after.tick(1/60);}
  assert.equal(after.step,null);
  assert.deepEqual(asked,['towel']);
  assert.equal(life.scene,null);
});

test('a set finished just before nine does not call a dog over after nine',()=>{
  let now=Date.parse('2026-12-24T20:59:40+08:00');
  const asked=[];
  const after=createAfterSet({clock:()=>now,doc:null,run:{start:s=>(asked.push(s),true),busy:()=>false,stop(){}}});
  after.begin();
  now+=30000;after.tick(2);after.tick(2);after.tick(2);
  assert.deepEqual(asked,['towel','drink']);
  assert.equal(after.step,null);
});
