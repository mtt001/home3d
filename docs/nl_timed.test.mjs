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
  }finally{globalThis.document=saved;}
});

// His day around the entry: `begun` lists what he set out to do and when.
function day(from){
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  let now=from;const begun=[];
  const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
    begin:id=>{begun.push([id,new Date(now+8*3600000).toISOString().slice(11,16)]);return {id,path:[],lasts:HOUSE[id]?.lasts??(id==='tea'?36:id==='juice'?52:undefined)};},stop(){}});
  life.open();
  return {life,begun,until(ms){while(now<ms){now+=500;life.settle();life.tick(.5,true,false);}},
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
    assert.deepEqual(book(understand(text).steps[0],at(asked)),{say:'好，'+time+' '+ADDABLE[id]});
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
