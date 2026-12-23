import test from 'node:test';
import assert from 'node:assert/strict';
import {intent} from './voice_intent.js';
import {match} from './voice_match.js';
import {understand} from './companion.js';
import {heldA,talkA} from './nl_heldout.mjs';
import {heldB,talkB} from './nl_heldout_b.mjs';
const code=s=>s.kind==='camera'?'camera-'+s.view:['power','curtain','window'].includes(s.kind)?s.kind+'-'+s.value:s.kind+(s.dog??'');
const hear=t=>match([t],x=>understand(x)).result?.steps.map(code).join('+');
test('free wording: action and object in any order, small words around them',()=>{
  for(const [t,want] of [['咖啡泡一下','brew'],['碗拿去洗一洗','wash'],['陽台的花幫我澆一下','balcony'],['坐在沙發上看電視','tv'],['莎拉去沙發睡覺','sofa1'],['洗完碗去澆花','balcony'],['外面好吵把窗關起來','window-0'],['瑪吉過來坐下','call0+sit0']])
    assert.equal(hear(t),want,t);
});
test('one word that cannot be placed and nothing runs',()=>{
  for(const t of ['陽台的花開得好漂亮','咖啡機好像壞了','爸爸煮的菜很鹹','狗狗睡很多','電視遙控器找不到'])assert.equal(intent(t).say,undefined,t);
});
test('phrases collected without the rules: at least 80 % run, talk never does',()=>{
  const rows=[heldA,heldB].join('\n').split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split('|'));
  const hit=rows.filter(([t,w])=>w.split(',').includes(hear(t))).length;
  assert.ok(hit/rows.length>=.8,hit+'/'+rows.length);
  assert.deepEqual([...talkA,...talkB].filter(hear),[]);
});
