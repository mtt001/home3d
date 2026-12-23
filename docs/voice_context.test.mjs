import test from 'node:test';
import assert from 'node:assert/strict';
import {match} from './voice_match.js';
import {understand} from './companion.js';

const run=(...texts)=>match(texts,understand).result?.steps.map(s=>s.kind+(s.dog??''));
test('free wording keeps an explicit dog across action boundaries and fallback',()=>{
  for(const [name,i] of [['瑪吉',0],['莎拉',1]]){
    assert.deepEqual(run(name+'過來再趴下'),['call'+i,'down'+i]);
    assert.deepEqual(run(name+'過來給我摸摸'),['call'+i,'pet'+i]);
    assert.deepEqual(run(name+'靠近一點過來'),['call'+i]);
    assert.deepEqual(run(name+'原地繞個圈'),['spin'+i]);
  }
  assert.deepEqual(run('瑪吉趴下再莎拉坐下'),['down0','sit1']);
  assert.deepEqual(run('叫瑪吉跟莎拉過來'),['call2']);
  assert.equal(run('莎拉過去','瑪吉過來'),undefined);
});
test('a report of a recall cannot fall through to the phonetic caller',()=>{
  for(const t of ['聽見聲音牠就跑過來','他把莎拉叫過來','我說瑪吉過來','瑪吉過來了',
    '她昨天有來過','我在看小說','看不清楚也別開燈','瑪吉不要過來再坐下'])
    assert.equal(run(t),undefined,t);
});
test('action and object work in either order with modifiers or a reason',()=>{
  for(const [t,k] of [['把午餐做一下','cook'],['我要用平板看照片','pad'],['請幫我把簾子合起來','curtain'],
    ['請把亮度調低','dim'],['請調高亮度','bright'],['屋裡太悶了幫我開窗','window']])
    assert.deepEqual(run(t),[k],t);
});
