import test from 'node:test';
import assert from 'node:assert/strict';
import {priority,idleAllowed,loadText} from './indoor_ui.js';
test('dock sleeps only when idle and outside a panel or operation',()=>{
  assert.ok(idleAllowed({}));
  for(const key of ['panel','dialog','tour','held','editing','keyboard'])assert.equal(idleAllowed({[key]:true}),false);
});
test('one status slot retains cancellation over loading and restores lower priorities',()=>{
  const live={active:true,loading:true,notice:true,command:true,hint:true};
  for(const [key,result] of [['active','command'],['notice','notice'],['loading','loading'],['command','command'],['hint','hint']]){
    assert.equal(priority(live),result);
    delete live[key];
  }
  assert.equal(priority(live),'');
});
test('a slow layer shows time without advancing the percentage',()=>{
  assert.equal(loadText('1%',0),'1%');
  assert.match(loadText('1%',21),/^1%.*21 秒.*等待/);
});
