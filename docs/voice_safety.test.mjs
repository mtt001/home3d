import test from 'node:test';
import assert from 'node:assert/strict';
import {match} from './voice_match.js';
import {understand} from './companion.js';
const run=(...texts)=>match(texts,understand);
test('a degree modifier is not a light switch',()=>{
  for(const s of ['燈太亮了暗一點','太刺眼了燈暗一點','燈暗一點','燈光調暗一點','把亮度降低一點'])
    assert.equal(run(s,'開燈').result?.steps[0].kind,'dim',s);
  assert.equal(run('燈亮一點').result.steps[0].kind,'bright');
  assert.equal(run('點燈').result.steps[0].kind,'on');
});
test('meal announcement preserves its subject or offers an explicit choice',()=>{
  assert.deepEqual(run('吃飯了','餵飯').choices,['主人吃飯','兩隻狗吃飯']);
  for(const s of ['他去吃飯了','爸爸吃飯了','我要吃飯了','主人吃飯了'])assert.equal(run(s).result?.steps[0].kind,'eat',s);
  assert.equal(run('莎拉吃飯了').result.steps[0].dog,1);
  assert.equal(run('瑪吉吃飯了').result.steps[0].dog,0);
});
import {guardedSpeech} from './voice_safety.js';
test('lower-ranked transcripts cannot bypass the HUD decision, even while matcher loads',()=>{
  for(const matcher of [null,match]){
    const resolve=(...said)=>guardedSpeech(said,matcher,understand);
    assert.deepEqual(resolve('吃飯了！','餵飯').choices,['主人吃飯','兩隻狗吃飯']);
    assert.equal(resolve('燈暗一點','開燈').result.steps[0].kind,'dim');
    assert.ok(!resolve('他去吃飯了','餵飯').result?.steps.some(s=>s.kind==='meal'));
  }
});
