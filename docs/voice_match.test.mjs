import test from 'node:test';
import assert from 'node:assert/strict';
import {match,phrases} from './voice_match.js';
import {understand} from './companion.js';

const go=(...t)=>match(t,x=>understand(x));
const run=(...t)=>go(...t).result?.steps.map(s=>s.kind+(s.dog??'')).join(' ');

test('every phrase we match against is a command that runs or asks which dog',()=>{
  for(const [said,means=said] of phrases.slice(9)){
    const r=understand(means);assert.ok(r.steps||r.ask,said+' → '+means);
    assert.ok(understand('瑪吉'+means).steps||r.steps,means);
  }
});
test('homophones of what was said still work (owner 12/22: 「麻吉過來」)',()=>{
  for(const [t,want] of [['麻吉過來','call0'],['麻吉過來。','call0'],['馬機過來','call0'],['媽祭 坐下','sit0'],['麻吉做下','sit0'],
    ['殺啦趴下','down1'],['沙啦上沙發','sofa1'],['麻吉莎拉過來','call2'],['麻吉過來坐下','call0 sit0'],['麻吉去除房','room0'],
    ['官燈','off'],['跑咖啡','brew'],['麻吉教','bark0'],['碰碰轉一圈','spin2'],['麻吉碰碰轉一圈','spin0']])assert.equal(run(t),want,t);
});
test('near sounds and everyday wording work',()=>{
  for(const [t,want] of [['麻吉你快過來一下','call0'],['叫麻吉過來好不好','call0'],['麻吉麻吉過來','call0'],['瑪麗過來','call0'],['麻吉來','call0'],
    ['麻吉他下','down0'],['莎娜坐下','sit1'],['麻吉坐下莎拉趴下','sit0 down1'],['麻吉回來','call0'],['麻吉專圈圈','spin0'],['出門散布','walk']])
    assert.equal(run(t),want,t);
});
test('opposites, refusals and chatter never run',()=>{
  for(const t of ['麻吉過去','麻吉不要坐下','麻吉別過來','麻吉起來','莎拉走開','麻吉在哪裡','麻吉好可愛','今天天氣很好','我等一下要去開會','不要過來','叫麻吉不要過來','喂你好','電視很好看','媽媽說要吃水果','不要關燈'])
    assert.equal(run(t),undefined,t+' → '+run(t));
});
test('下沙發 calls her down and never sends her up (12/23)',()=>{
  for(const t of ['麻吉下沙發','麻吉從沙發下來','麻吉下來'])assert.equal(run(t),'call0',t);
  assert.equal(run('麻吉上沙發'),'sofa0');
});
test('whatever else was heard, 過來 calls the dogs (owner 12/22)',()=>{
  for(const [t,want] of [['過來','call2'],['國來','call2'],['麻將過來','call0'],['媽咪過來','call0'],['殺了過來','call1'],['欸那個麻吉趕快給我過來這邊','call0'],
    ['小狗狗過來','call2'],['嘰嘰喳喳過來','call2'],['快點過來啦','call2'],['馬雞過來做下','call0 sit0'],['麻吉莎啦都過來','call2'],['麻吉過來吃水果','call0']])
    assert.equal(run(t),want,t+' → '+run(t));
});
test('play and ball words (owner 12/22: 去玩玩、坐下、找球球)',()=>{
  for(const [t,want] of [['去玩玩','romp2'],['麻吉去玩玩','romp0'],['去玩','romp2'],['莎拉去玩完','romp1'],['坐下','sit2'],['做下','sit2'],['麻吉坐下','sit0'],
    ['找球球','search2'],['麻吉找球球','search0'],['照球球','search2'],['找求求','search2'],['莎拉去找球','search1'],['麻吉丟球球','fetch0'],['麻吉過來去玩玩','call0 romp0']])
    assert.equal(understand(t).steps?.map(s=>s.kind+(s.dog??'')).join(' ')??run(t),want,t);
});
test('a later guess of the recogniser is used, and unclear speech offers choices',()=>{
  assert.equal(run('嗎雞塊','麻吉過來'),'call0');
  const {choices}=go('麻吉過去');
  assert.ok(choices.includes('瑪吉過來'),choices.join());
  assert.ok(choices.every(c=>understand(c).steps));
});
test('做運動 starts a workout and 停止 ends everything (12/23)',()=>{
  for(const said of ['做運動','去做運動','我們做運動吧','去運動','開始運動'])assert.equal(run(said.replace('我們','')),'workout',said);
  for(const said of ['停止','停','停一下','停下來','停止看電視','取消'])assert.equal(run(said),'stop',said);
  assert.equal(run('停止運動'),'rest');
  for(const said of ['不要停','不要停止','聽'])assert.notEqual(run(said),'stop',said);
});
test('寶寶過來 is a call, not 抱起',()=>{
  for(const [said,want] of [['寶寶過來','call'],['瑪吉寶寶過來','call0'],['寶寶瑪吉過來','call0']])assert.ok(run(said).startsWith(want),said+' -> '+run(said));
  for(const said of ['抱抱瑪吉','抱瑪吉','抱麻吉','抱起瑪吉','瑪吉抱抱'])assert.equal(run(said),'hold0',said);
  assert.equal(run('抱莎拉'),'hold1');assert.equal(run('摸摸瑪吉'),'pet0');
});
