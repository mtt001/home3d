import test from 'node:test';
import assert from 'node:assert/strict';
import {createDirectorState} from './director_state.js';
const first={text:'看電視',shot:'family',dwell:5},second={text:'看書',shot:'owner',dwell:10};

test('director uses ordered shots, pauses without issuing another action and can play after completion',()=>{
  const seen=[],p=createDirectorState(a=>seen.push(a));
  assert.equal(p.play(),false);
  p.add(first);p.add(second);p.play();p.tick(4);p.pause();p.tick(30);
  assert.equal(p.state,'paused');assert.deepEqual(seen,[first]);
  p.play();assert.equal(p.tick(1),'next');assert.equal(p.tick(10),'finished');
  assert.deepEqual(seen,[first,second]);
  p.play();assert.deepEqual(seen,[first,second,first]);
});
test('replay returns to shot one and editing cannot remove an active shot',()=>{
  const calls=[],p=createDirectorState(a=>calls.push(a.text));
  p.add(first);p.add(second);p.play();p.tick(5);
  assert.equal(p.remove(1),false);p.pause();p.replay();
  assert.deepEqual(calls,['看電視','看書','看電視']);
  p.stop();p.remove(1);p.remove(0);assert.equal(p.replay(),false);p.tick(100);
});
test('refused camera or activity leaves the sequence editable with no pending actions',()=>{
  const p=createDirectorState((a,i)=>i===0);
  p.add(first);p.add(second);p.play();assert.equal(p.tick(5),'failed');
  assert.equal(p.state,'editing');assert.equal(p.index,0);assert.equal(p.remove(1),true);
});
