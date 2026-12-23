import test from 'node:test';
import assert from 'node:assert/strict';
import {match,reword} from './voice_match.js';
import {need} from './voice_needs.js';
import {understand} from './companion.js';
import {direct,indirect,speech,talk,half} from './nl_heldout_c.mjs';

const valued=['power','curtain','window','outfit'];
const code=s=>s.kind==='camera'?'camera-'+s.view:valued.includes(s.kind)?s.kind+'-'+s.value:
  (s.kind==='call'&&s.label.endsWith('下來')?'getdown':s.kind)+(s.dog??'');
const hear=t=>(understand(t).steps||match([t],x=>understand(x)).result?.steps)?.map(code).join('+');

test('saying how things are starts what follows from it',()=>{
  for(const [t,want] of [['房間好暗','on'],['口好渴喔','drink'],['狗狗餓了','meal2'],['瑪吉肚子餓了','meal0'],
    ['燈好刺眼','dim'],['盆栽都乾掉了','balcony'],['肩膀好緊','stretch'],['莎拉好興奮冷靜一下','sit1']])assert.equal(hear(t),want,t);
});
test('a longer story about the same things is not a need',()=>{
  for(const t of ['昨天房間好暗','他說他口好渴','狗狗餓了會一直叫對吧','碗還沒洗','瑪吉好可愛'])assert.equal(need(t)?.say,undefined,t);
  assert.deepEqual(need('瑪吉好可愛').near,['摸摸瑪吉']);
});
test('a word of the same sound is read as the command word',()=>{
  assert.equal(reword('開窗乎'),'開窗戶');
  for(const [t,want] of [['把燈觀掉','off'],['接店話','phone'],['交花','balcony'],['去喝睡','drink']])assert.equal(hear(t),want,t);
});
test('one thing named twice runs once',()=>{
  assert.equal(hear('做個伸展拉筋'),'stretch');
});
test('two orders in one sentence with the newer activities',()=>{
  for(const [t,want] of [['喝水然後聽音樂','drink+music'],['接電話再做八段錦','phone+baduanjin'],['換睡衣然後關燈','outfit-sleep+off']])
    assert.equal(hear(t),want,t);
});
test('half A of the 12/24 set stays at its level; its chatter starts nothing',()=>{
  for(const [name,list,floor] of [['direct',direct,.95],['indirect',indirect,.85],['speech',speech,.9]]){
    const rows=half(list).map(l=>l.split('|')), hit=rows.filter(([t,w])=>w.split(',').includes(hear(t))).length;
    assert.ok(hit/rows.length>=floor,name+' '+hit+'/'+rows.length);
  }
  assert.deepEqual(talk.filter(hear),[]);
});
test('「先餵狗再自己吃飯」: the dogs eat once, then he does', async () => {
  const {understand:read}=await import('./companion.js');
  const labels=t=>read(t).steps?.map(s=>s.label);
  assert.deepEqual(labels('先餵兩隻狗再自己吃飯'),['兩隻狗 → 開飯','主人吃飯']);
  assert.deepEqual(labels('我自己吃飯'),['主人吃飯']);
  assert.ok(!labels('瑪吉自己吃飯')?.includes('主人吃飯'));
});
