import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {speechGuard,guardedSpeech} from './voice_safety.js';
import {match} from './voice_match.js';
test('negating a named pickup puts that dog down',()=>{
 const steps=understand('不要抱瑪吉過來').steps;
 assert.deepEqual(steps?.map(s=>[s.kind,s.dog]),[['putdown',0]]);
});
test('wrapping and fullness cannot be decoded as a pickup',()=>{
 for(const s of ['包起來','飽起來','包瑪吉起來','飽瑪吉起來']){
  assert.equal(speechGuard(s),'other');
  assert.ok(!guardedSpeech([s,'抱起來'],match,understand)?.result);
  assert.ok(!match([s,'抱起來'],understand)?.result);
 }
 assert.equal(understand('抱瑪吉').steps[0].kind,'hold');
});
