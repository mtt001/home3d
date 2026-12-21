import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from './nl_grammar.js';

const labels=t=>parse(t).steps?.map(s=>[s.kind,s.dog]);
test('voice phrases without punctuation split into steps',()=>{
  assert.deepEqual(labels('瑪吉過來坐下'),[['call',0],['sit',0]]);
  assert.deepEqual(labels('莎拉過來，坐下'),[['call',1],['sit',1]]);
  assert.deepEqual(labels('瑪吉 蹦蹦轉一圈'),[['spin',0]]);
  assert.deepEqual(labels('莎拉趴下'),[['down',1]]);
  assert.deepEqual(labels('Maggie sit'),[['sit',0]]);
});
test('two names together mean both dogs',()=>{
  for(const t of ['瑪吉莎拉過來','瑪吉/莎拉過來','莎拉和瑪吉坐下'])assert.equal(parse(t).steps[0].dog,2,t);
});
test('common mishearings of the names still reach the right dog',()=>{
  assert.equal(parse('馬吉轉圈').steps[0].dog,0);
  assert.equal(parse('沙拉坐下').steps[0].dog,1);
});
test('trailing connectors still fail closed',()=>{
  assert.ok(!parse('瑪吉過來再').steps);
  assert.ok(!parse('瑪吉不要坐下').steps);
});

test('bark test command and spoken fetch variants (owner 12/21)', () => {
  for (const [text, kind, dog] of [['瑪吉叫','bark',0],['瑪吉 叫','bark',0],['莎拉叫一聲','bark',1],['瑪吉汪汪','bark',0],['瑪吉去撿球球','fetch',0],['撿球','fetch',2]]) {
    const r = parse(text);
    assert.equal(r.steps?.[0]?.kind, kind, text);
    assert.equal(r.steps[0].dog, dog, text);
  }
  assert.equal(parse('瑪吉叫過來').steps[0].kind, 'call');
});
