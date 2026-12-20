import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBus,distance} from './command_feedback.js';

test('synchronous receipt, progress, suppression, success and replay',()=>{
  const events=[];
  const send=createBus(event=>events.push(event));
  let calls=0;
  const run=()=>send('window','窗邊',t=>{calls++;t.progress(distance({x:0,y:0},{x:320,y:0}));});
  const t=run();
  assert.equal(t.detail,'3.2 m');
  assert.equal(run(),t);
  t.done();
  assert.deepEqual(events,['received','start','progress','highlight','done']);
  assert.equal(calls,1);
  t.replay();
  assert.equal(calls,2);
});
test('cancel only once, ignore stale completion and keep failure reason',()=>{
  let stops=0;
  const send=createBus();
  const a=send('pet','瑪吉',t=>t.stop=()=>stops++,'dog');
  const b=send('meal','莎拉',t=>t.fail('沒有空地'),'dog');
  a.cancel();a.done();
  assert.equal(stops,1);
  assert.equal(a.state,'cancel');
  assert.equal(b.state,'fail');
  assert.equal(b.detail,'沒有空地');
});
