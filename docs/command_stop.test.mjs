import test from 'node:test';
import assert from 'node:assert/strict';
import {createBus} from './command_feedback.js';

test('停止 cancels every running ticket once, except its own',()=>{
  const bus=createBus(), stopped=[];
  const a=bus('a','a',t=>{t.stop=()=>stopped.push('a');}), b=bus('b','b',t=>{t.stop=()=>stopped.push('b');});
  const done=bus('c','c',t=>t.done());
  const stop=bus('stop','停止',t=>{bus.cancelAll(t);t.done();});
  assert.deepEqual([a.state,b.state,done.state,stop.state],['cancel','cancel','done','done']);
  assert.deepEqual(stopped,['a','b']);
  bus.cancelAll();assert.deepEqual(stopped,['a','b']);
});
