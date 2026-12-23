import test from 'node:test';
import assert from 'node:assert/strict';
import {need} from './voice_needs.js';
import {match} from './voice_match.js';
import {understand} from './companion.js';
import {read} from './activity_plan.js';
import {dispatch} from './nl_actions.js';

const interpret=(t,d)=>understand(t,d);
const run=t=>interpret(t).steps??match([t],interpret).result?.steps;
const kinds=t=>(run(t)??[]).map(s=>s.kind);

test('「不」 in front of how he is starts nothing',()=>{
  for(const text of ['我不睏','我還不想睡','不想睡覺','不悶','房間一點都不悶','不渴','燈不刺眼','狗狗不餓','我不累不想睡'])
    assert.equal(need(text,true)?.say,undefined,text),assert.deepEqual(kinds(text),[],text);
});

test('a 「不」 that is part of the complaint still works',()=>{
  for(const [text,say] of [['房間好不通風','開窗'],['看不清楚','開燈'],['燈太亮眼睛不舒服','燈調暗'],['不要開那麼亮','燈調暗']])
    assert.equal(need(text,true)?.say,say,text);
});

test('a refused step is not run from a chain',()=>{
  for(const text of ['不要散步，先吃飯','我不想散步然後喝水']){
    assert.equal(read(text,{interpret,resolve:said=>match(said,interpret)}),null,text);
    assert.ok(!kinds(text).includes('walk'),text);
  }
});

test('asking after both dogs is a view of the family',()=>{
  assert.equal(need('瑪吉和莎拉在幹嘛',true)?.say,'看全家');
});

test('慢動作 names the jog beat only while he jogs',()=>{
  const ask=(program)=>dispatch({kind:'coach',value:'slow',label:'慢動作 '+program},
    {allowed:()=>true,stage:{dataset:{fpvWorkout:'1'}},fpv:{coachWorkout:()=>false,workoutProgram:program}}).detail;
  assert.match(ask('jog'),/180/);
  assert.equal(ask(null),'還沒開始示範');          // still walking to the spot
  assert.equal(ask('taichi-set'),'還沒開始示範');
});
