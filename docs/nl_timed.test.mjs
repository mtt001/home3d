// A request with a time goes into 今天的安排 and is carried out once at that time.
import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {parse} from './nl_grammar.js';
import {read as chain} from './activity_split.js';
import {ADDABLE,book,when} from './nl_timed.js';
import {dispatch,runPlan} from './nl_actions.js';
import {installFeedback} from './command_feedback.js';
import {createPlans} from './activity_plan.js';
import {match} from './voice_match.js';
import {useStorage,read,remove,move} from './day_edits.js';
import {listing} from './day_view.js';
import {createLife,storyAt,storyDay} from './owner_life.js';
import {HOUSE} from './life_house.js';

const at=(t,day='2027-01-04')=>Date.parse(day+'T'+t+':00+08:00');
const clock=(t,time)=>t.mock.method(Date,'now',()=>at(time));
function fresh(){
  const kept={},storage={getItem:k=>kept[k]??null,setItem(k,v){kept[k]=String(v);},removeItem(k){delete kept[k];}};
  useStorage(()=>storage);
}
const readers=[parse,understand];
const chained=text=>chain(text,{interpret:x=>understand(x),resolve:()=>({})});

test('phrases with a time, asked at 14:00',t=>{
  clock(t,'14:00');
  const cases={
    '下午三點泡茶':'15:00 泡茶','晚上七點半擦桌子':'19:30 擦桌子','三點半倒垃圾':'15:30 倒垃圾',
    '15:30 打果汁':'15:30 打果汁','15：30打果汁':'15:30 打果汁','半小時後泡茶':'14:30 泡茶','三十分鐘後泡茶':'14:30 泡茶',
    '10分鐘後喝水':null,'一個半小時後洗碗':'15:30 洗碗','兩小時後看電視':'16:00 看電視','半小時以後泡茶':'14:30 泡茶',
    '請在下午三點幫我泡茶':'15:00 泡茶','下午3點15分泡茶':'15:15 泡茶','三點十五泡茶':'15:15 泡茶',
    '下午三點二十分泡茶':'15:20 泡茶','三點一刻泡茶':'15:15 泡茶','三點，泡茶':'15:00 泡茶','三點再泡茶':'15:00 泡茶',
    '三點的時候泡茶':'15:00 泡茶','十點睡覺':'22:00 睡覺','晚上九點刷牙':'21:00 刷牙','十五點泡茶':'15:00 泡茶',
    '下午五點餵狗':'17:00 餵狗狗','下午四點收衣服':'16:00 收衣服','傍晚六點吸地板':'18:00 吸地板'
  };
  for(const [text,label] of Object.entries(cases))for(const interpret of readers){
    const steps=interpret(text).steps;
    assert.equal(steps?.length,1,text);assert.equal(steps[0].kind,'timed',text);
    if(label)assert.equal(steps[0].label,label,text);else assert.ok(steps[0].fail,text);
    assert.equal(chained(text),null,text);
  }
});
test('the next time still to come today; a time gone by is said so',()=>{
  const minute=(spec,now)=>when(spec,at(now)).minute;
  assert.equal(minute({hour:3,minute:30},'02:00'),210);
  assert.equal(minute({hour:3,minute:30},'14:00'),930);
  assert.equal(minute({hour:12,minute:0},'08:00'),720);
  assert.match(when({hour:3,minute:0},at('16:00')).error,/15:00 已經過了/);
  assert.match(when({hour:9,minute:0,period:'早上'},at('14:00')).error,/09:00 已經過了/);
  assert.match(when({hour:12,minute:0,period:'晚上'},at('14:00')).error,/明天/);
  assert.match(when({delay:30},at('23:45')).error,/明天/);
});
test('what the panel cannot add is refused with nothing started',t=>{
  clock(t,'14:00');
  for(const text of ['三點散步','三點帶狗狗去散步','三點丟球','三點瑪吉過來','三點做八段錦','三點開始健身','三點幫瑪吉梳毛','三點喝水','三點關燈','早上九點泡茶'])
    for(const interpret of readers){
      const steps=interpret(text).steps;
      assert.equal(steps?.length,1,text);assert.ok(steps[0].fail,text);
    }
});
test('refusals, questions, reports, reminders and other numbers stay as they were',t=>{
  clock(t,'14:00');
  for(const text of ['不要三點泡茶','三點不要泡茶','三點別泡茶','三點泡茶了嗎','三點泡過茶了','三點泡茶了','下午三點已經泡茶','七點叫我','七點叫我泡茶','三點式','慢三點','走三圈','昨天下午三點泡茶'])
    for(const interpret of [...readers,chained]){
      const result=interpret(text);
      assert.ok(!result?.steps?.some(s=>['timed','tea','time'].includes(s.kind)),text);
    }
  assert.deepEqual(parse('晚上八點').steps.map(s=>s.kind),['time']);
  assert.deepEqual(parse('慢一點').steps.map(s=>s.kind),['coach']);
});
test('one thing at a time: nothing after a timed one starts at once',t=>{
  clock(t,'14:00');
  for(const text of ['三點泡茶然後看電視','三點泡茶再看電視'])for(const interpret of [...readers,chained])
    assert.match(interpret(text).error,/分開說/,text);
  assert.deepEqual(understand('看電視然後三點泡茶').steps.map(s=>s.kind),['tv','timed']);
});
test('先喝茶了再看電視 is tea, then TV',()=>{
  for(const text of ['先喝茶了再看電視','先泡茶了再看電視'])for(const interpret of [...readers,chained])
    assert.deepEqual(interpret(text).steps?.map(s=>s.kind),['tea','tv'],text);
  for(const interpret of readers)assert.deepEqual(interpret('喝茶了，去看電視').steps.map(s=>s.kind),['tv']);
});
test('every name is something the day can run',()=>{
  const panel=new Set(storyDay.filter(r=>!r[3]).map(r=>r[1]));
  for(const id of Object.keys(ADDABLE))assert.ok(panel.has(id)||Object.hasOwn(HOUSE,id)||id==='coffee',id);
  for(const id of panel)assert.ok(ADDABLE[id],id);
});
test('the request writes today’s list, once, and starts nothing',t=>{
  fresh();clock(t,'14:00');
  const calls=[],ctx={clock:()=>at('14:00'),allowed:()=>false,fpv:{startScene:(...a)=>calls.push(a)}};
  const say=text=>dispatch(understand(text).steps[0],ctx);
  const first=say('下午三點泡茶');
  assert.equal(first.state,'done');assert.equal(first.reply,'好，15:00 泡茶');
  say('下午三點泡茶');
  assert.equal(read(at('14:00')).added.length,1);
  const row=listing(at('14:00')).find(e=>e.key==='+0-tea');
  assert.deepEqual([row.hour,row.label,row.state],[15,'泡茶','later']);
  assert.match(say('早上九點泡茶').detail,/09:00 已經過了/);
  assert.match(say('三點散步').detail,/不能指定時間/);
  assert.equal(read(at('14:00')).added.length,1);
  assert.deepEqual(calls,[]);
  // Removed, then asked again: it is back.
  remove('+0-tea',at('14:00'));say('下午三點泡茶');
  assert.equal(listing(at('14:00')).filter(e=>e.id==='tea'&&e.hour===15).length,1);
});
test('a timed request leaves what is going on alone',t=>{
  fresh();clock(t,'14:00');
  let stopped=0;
  const previous=Object.assign(()=>stopped++,{ticket:{state:'running'}});
  const plans=createPlans({allowed:()=>true,clock:()=>at('14:00'),fpv:{}});
  const next=plans.go(parse('下午三點泡茶').steps,previous);
  assert.equal(stopped,0);next();assert.equal(stopped,1);
});

test('the chip at the top: booked, not done; a refusal once; no 重播',t=>{
  fresh();clock(t,'14:00');t.mock.timers.enable({apis:['setTimeout']});
  const saved=globalThis.document,chips=[];
  const element=()=>({dataset:{},children:[{},{},{}],append(){},prepend(){},remove(){},set innerHTML(v){}});
  globalThis.document={createElement:()=>{const node=element();chips.push(node);return node;}};
  try{
    installFeedback(element());
    const ctx={clock:()=>at('14:00'),loading:()=>true,fpv:{}};
    for(const [text,chip,reply] of [['下午三點泡茶','已安排 ・ 15:00 泡茶','好，15:00 泡茶'],['早上三點泡茶','03:00 已經過了，沒有安排']]){
      const {ticket}=runPlan(understand(text).steps,ctx);
      t.mock.timers.tick(600);
      const [shown,action]=chips.at(-1).children;
      assert.equal(shown.textContent,chip);assert.equal(action.hidden,true);
      // The chat reads these, as before.
      assert.equal(ticket.reply,reply);assert.equal(ticket.detail,reply?'':chip);
    }
    // Two in one sentence: one chip says both.
    const {ticket}=runPlan(understand('四點泡茶，五點看電視').steps,ctx);
    assert.equal(ticket.chip,'已安排 ・ 16:00 泡茶 › 17:00 看電視');
  }finally{globalThis.document=saved;}
});

// His day around the entry: `begun` lists what he set out to do and when.
function day(from){
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  let now=from,free=true;const begun=[];
  const start=()=>{const l=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
    begin:id=>{begun.push([id,new Date(now+8*3600000).toISOString().slice(11,16)]);return {id,path:[],lasts:HOUSE[id]?.lasts??(id==='tea'?36:id==='juice'?52:undefined)};},stop(){}});l.open();return l;};
  let life=start();
  return {begun,get life(){return life;},
    until(ms){while(now<ms){now+=500;life.settle();life.tick(.5,free,false);}},
    free(on){free=on;},reload(){life=start();},
    jump(ms){now=ms;life.reset();begun.length=0;life.open();},
    end(){[globalThis.window,globalThis.document]=saved;}};
}
const count=(begun,id,from,to)=>begun.filter(([what,t])=>what===id&&t>=from&&t<to).length;

for(const [text,asked,id,time,end] of [
  ['下午三點泡茶','14:40','tea','15:00','15:17'],
  ['下午三點擦桌子','14:40','wipe','15:00','15:17'],
  ['下午一點打果汁','12:40','juice','13:00','13:40'],
  ['下午一點倒垃圾','12:40','trash','13:00','13:40'],
  ['下午一點刷牙','12:40','brush','13:00','13:40'],
  ['晚上七點泡茶','18:40','tea','19:00','19:29'],
  ['晚上十一點擦桌子','22:40','wipe','23:00','23:30']
])test('carried out at the time, once, and gone the next day: '+text,t=>{
  fresh();t.mock.method(Date,'now',()=>at(asked));
  const home=day(at(asked));
  try{
    assert.equal(book(understand(text).steps[0],at(asked)).say,'好，'+time+' '+ADDABLE[id]);
    const before=time.slice(0,3)+'00';
    home.until(at(before)-1000);
    assert.equal(count(home.begun,id,asked,before),0);
    home.until(at(end));
    assert.equal(count(home.begun,id,time,end),1,JSON.stringify(home.begun));
    assert.notEqual(home.life.scene,id);
    // The next day: the list is the routine again.
    home.jump(at(asked,'2027-01-05'));
    home.until(at(end,'2027-01-05'));
    assert.equal(count(home.begun,id,time,end),0,JSON.stringify(home.begun));
    assert.equal(read(at(time,'2027-01-05')).added.length,0);
  }finally{home.end();}
});
test('asked for at the hour the routine has it too, juice is made once',t=>{
  fresh();t.mock.method(Date,'now',()=>at('15:25'));
  const home=day(at('15:25'));
  try{
    book(parse('15:30 打果汁').steps[0],at('15:25'));
    home.until(at('16:20'));
    assert.equal(count(home.begun,'juice','15:30','16:20'),1,JSON.stringify(home.begun));
  }finally{home.end();}
});
test('moved or removed on the list, it follows the list',t=>{
  fresh();t.mock.method(Date,'now',()=>at('12:40'));
  const home=day(at('12:40'));
  try{
    book(parse('下午一點擦桌子').steps[0],at('12:40'));
    book(parse('下午一點半倒垃圾').steps[0],at('12:40'));
    move('+0-wipe',13.25,at('12:40'));remove('+1-trash',at('12:40'));
    home.until(at('13:55'));
    assert.equal(count(home.begun,'wipe','12:40','13:15'),0);
    assert.equal(count(home.begun,'wipe','13:15','13:55'),1,JSON.stringify(home.begun));
    assert.equal(count(home.begun,'trash','12:40','13:55'),0);
  }finally{home.end();}
});

// The page's microphone (nl_command.js): the chain, the sentence as written, then the sound matcher.
function heard(text){
  const many=chained(text);
  if(many?.steps)return many.steps;
  const result=understand(text);
  return (result.steps?result:match([text],x=>understand(x)).result)?.steps??[];
}
const kinds=steps=>steps.map(s=>s.kind);

test('取消／停止 with a time takes that booking back, and books or stops nothing else',t=>{
  fresh();clock(t,'14:00');
  const say=text=>book(heard(text)[0],at('14:00'));
  for(const text of ['取消下午三點的泡茶','取消下午三點泡茶','停止三點泡茶','不要下午三點泡茶了','三點泡茶取消']){
    assert.deepEqual(kinds(heard(text)),['timed'],text);
    say('下午三點泡茶');
    assert.equal(say(text).say,'好，取消 15:00 泡茶',text);
    assert.equal(listing(at('14:00')).filter(e=>e.id==='tea'&&e.hour===15).length,0,text);
    assert.equal(say(text).error,'15:00 沒有安排泡茶',text);
  }
});
test('a booking already under way is not taken back',t=>{
  fresh();t.mock.method(Date,'now',()=>at('14:59'));
  const home=day(at('14:59'));
  try{
    book(heard('下午三點擦桌子')[0],at('14:59'));
    home.until(at('15:00')+5000);
    assert.equal(book(parse('取消三點擦桌子').steps[0],at('14:59')).error,'15:00 擦桌子已經開始了');
    assert.equal(home.life.scene,'wipe');
  }finally{home.end();}
});
test('整理 is not 整點; 我要／以後／之後 book; nothing of it starts now',t=>{
  clock(t,'14:00');
  const cases={'下午三點整理客廳':'15:00 整理客廳','三點整理床鋪':'15:00 整理床鋪','三點整泡茶':'15:00 泡茶','我要下午三點泡茶':'15:00 泡茶',
    '我想三點泡茶':'15:00 泡茶','我想要三點泡茶':'15:00 泡茶','下午三點我要泡茶':'15:00 泡茶','下午三點以後泡茶':'15:00 泡茶','三點之後泡茶':'15:00 泡茶',
    '好，三點泡茶':'15:00 泡茶','三點泡茶，謝謝':'15:00 泡茶','十點就寢':'22:00 睡覺','半夜十一點睡覺':'23:00 睡覺','1.5小時後泡茶':'15:30 泡茶','三點 15 分 泡茶':'15:15 泡茶'};
  for(const [text,label] of Object.entries(cases))assert.deepEqual(heard(text).map(s=>s.label),[label],text);
  for(const text of ['晚上一點睡覺','零點泡茶','半夜十二點睡覺'])assert.match(heard(text)[0].fail,/明天/,text);
  assert.equal(parse('中午十二點吃午餐').steps[0].fail,'12:00 已經過了，沒有安排');
  Date.now=()=>at('11:00');
  assert.equal(parse('中午十二點吃午餐').steps[0].label,'12:00 午餐');
});
test('a time with the TV, lights, curtains, windows or camera is refused; nothing acts now',t=>{
  clock(t,'14:00');
  for(const text of ['晚上十點關電視','三點關窗簾','三點開電視','三點開燈','三點把燈關掉','三點燈調暗','三點開窗','三點看瑪吉'])
    assert.deepEqual(heard(text).map(s=>s.fail),['這件事不能指定時間，沒有安排'],text);
  assert.deepEqual(kinds(heard('時間下午三點')),['time']);
});
test('by voice too: reports, and sentences with a time that are not understood, start nothing',t=>{
  clock(t,'14:00');
  for(const text of ['下午三點泡茶了','下午三點倒垃圾了','三點洗臉刷牙','十點關燈睡覺','三點前泡茶','三點泡了茶','下午三點泡查','三點鐘幫我泡個茶茶'])
    assert.deepEqual(kinds(heard(text)).filter(k=>k!=='time'),[],text);
});

// Bookings wait until they are done.
function booked(t,start,texts){
  fresh();t.mock.method(Date,'now',()=>at(start));
  const home=day(at(start));
  for(const text of texts)book(understand(text).steps[0],at(start));
  return home;
}
const order=(home,from)=>home.begun.filter(([,time])=>time>=from).map(([id])=>id);
test('due together or a minute apart: one after the other, in time order, before the routine',t=>{
  const home=booked(t,'12:40',['下午一點泡茶','下午一點擦桌子','下午一點零一分倒垃圾']);
  try{
    home.until(at('13:20'));
    assert.deepEqual(order(home,'13:00').filter(id=>id!=='tv'),['tea','wipe','trash'],JSON.stringify(home.begun));
  }finally{home.end();}
});
for(const [what,act] of [['busy with something asked',home=>home.life.ask('cook')],['out walking',home=>{home.life.cancel();home.free(false);}]])
test('due while he is '+what+': done afterwards',t=>{
  const home=booked(t,'14:40',['下午三點泡茶']);
  try{
    home.until(at('14:59'));act(home);
    home.until(at('15:40'));home.free(true);
    home.until(at('16:20'));
    assert.equal(home.begun.filter(([id,time])=>id==='tea'&&time!=='15:18').length,1,JSON.stringify(home.begun));
  }finally{home.end();}
});
test('an evening booking left past bedtime is not done in the night',t=>{
  const home=booked(t,'21:00',['晚上九點半擦桌子']);
  try{
    home.until(at('21:20'));home.life.cancel();home.free(false);home.until(at('22:10'));home.free(true);
    home.until(at('22:40'));
    assert.ok(!order(home,'21:00').includes('wipe'),JSON.stringify(home.begun));
  }finally{home.end();}
});
test('finished stays finished after a reload, also at the routine’s own hour',t=>{
  const home=booked(t,'15:25',['15:30 打果汁','下午三點半擦桌子']);
  try{
    home.until(at('15:40'));home.reload();home.until(at('15:50'));
    assert.deepEqual(['juice','wipe'].map(x=>count(home.begun,x,'15:30','15:50')),[1,1],JSON.stringify(home.begun));
    assert.equal(count(home.begun,'juice','15:40','15:50'),0);
  }finally{home.end();}
});
test('one he stopped is not started again by itself, reload or not',t=>{
  const home=booked(t,'14:40',['下午三點擦桌子']);
  try{
    home.until(at('15:00')+5000);home.life.cancel();
    home.until(at('15:08'));home.reload();home.until(at('15:15'));
    assert.equal(count(home.begun,'wipe','14:40','15:15'),1,JSON.stringify(home.begun));
  }finally{home.end();}
});

test('an afternoon wash leaves the evening one; at the routine’s own hour the job before is not repeated',t=>{
  for(const [text,asked,id,from,to,times,before] of [
    ['下午三點洗臉','14:40','facewash','20:30','22:10',1],
    ['傍晚六點餵狗','17:20','bowls','17:40','18:55',1,'cook'],
    ['下午四點半收衣服','16:05','takein','16:20','17:00',1,'stretch'],
  ]){
    fresh();const clockAt=t.mock.method(Date,'now',()=>at(asked));
    const {steps}=understand(text);assert.ok(book(steps[0],at(asked)).say,text);
    const d=day(at(asked));
    try{
      d.until(at(from));const n=before&&d.begun.filter(([x])=>x===before).length;
      d.until(at(to));
      assert.equal(count(d.begun,id,from,to),times,text+' '+JSON.stringify(d.begun));
      if(before)assert.equal(d.begun.filter(([x])=>x===before).length,n,text+' again '+before+' '+JSON.stringify(d.begun));
    }finally{d.end();clockAt.mock.restore();}
  }
});
