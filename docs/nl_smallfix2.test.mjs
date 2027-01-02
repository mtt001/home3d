// 停止X, 開始／該…了, reports of tea, one booked and one refused, and the alarm there is none of.
import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from './nl_grammar.js';
import {understand} from './companion.js';
import {read} from './activity_split.js';
import {match} from './voice_match.js';
import {useStorage} from './day_edits.js';
import {runPlan} from './nl_actions.js';
import {installFeedback} from './command_feedback.js';

const at=t=>Date.parse('2027-01-05T'+t+':00+08:00');
const clock=(t,time)=>t.mock.timers.enable({apis:['Date'],now:at(time)});
const heard=text=>read(text,{interpret:understand,resolve:()=>({})})??understand(text);
const kinds=r=>r?.steps?.map(s=>s.kind);
const ACTS=['洗手','洗臉','洗碗','刷牙','泡茶','泡咖啡','打果汁','煮飯','看書','擦桌子','倒垃圾','晾衣服','睡覺','散步','喝水','打太極','健身'];

test('停止／取消／暫停 an act only stops: it never starts it again',t=>{
  clock(t,'14:00');
  for(const act of ACTS)for(const verb of ['停止','取消','暫停']){
    const text=verb+act,want=text==='停止健身'?['rest']:['stop'];
    for(const interpret of [parse,understand,heard])assert.deepEqual(kinds(interpret(text)),want,text);
    assert.deepEqual(kinds(match([text],understand).result),want,text);
  }
  for(const text of ['停止洗手了','幫我停止洗手','洗手停止'])assert.deepEqual(kinds(heard(text)),['stop'],text);
  assert.deepEqual(kinds(heard('停止洗手然後看電視')),['stop','tv']);
  assert.deepEqual(kinds(heard('停止洗手，洗臉')),['stop','facewash']);
});
test('a command and a time without a comma: both parts',t=>{
  clock(t,'14:00');
  assert.deepEqual(kinds(heard('停止健身三點泡茶')),['rest','timed']);
  assert.deepEqual(kinds(heard('關燈三點泡茶')),['off','timed']);
  assert.deepEqual(kinds(heard('取消下午三點的泡茶')),['timed']);
});
test('開始洗手 and 該洗手了 wash the hands, as for the face',t=>{
  clock(t,'14:00');
  for(const text of ['開始洗手','該洗手了','洗把手','開始洗臉','該洗臉了'])
    for(const interpret of [parse,heard])assert.deepEqual(kinds(interpret(text)),[text.includes('臉')?'facewash':'handwash'],text);
});
test('tea reported starts nothing; thirsty, tea is made',t=>{
  clock(t,'14:00');
  for(const text of ['我們喝茶了','爸爸喝茶了']){
    for(const interpret of [parse,heard])assert.ok(!interpret(text)?.steps,text);
    assert.ok(!match([text],understand).result,text);
  }
  for(const text of ['渴了喝茶','渴了泡茶','爸爸該喝茶了'])assert.deepEqual(kinds(heard(text)),['tea'],text);
});
test('there is no alarm: said so, nothing booked or stopped',t=>{
  clock(t,'14:00');
  for(const text of ['取消三點的鬧鐘','取消鬧鐘']){
    const result=heard(text);
    assert.ok(!result.steps,text);assert.match(result.error,/沒有鬧鐘/,text);
  }
});
test('one booked, one refused: both told; the refusal goes by itself',t=>{
  const m=new Map();useStorage(()=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}));
  clock(t,'14:00');t.mock.timers.reset();t.mock.timers.enable({apis:['Date','setTimeout'],now:at('14:00')});
  const saved=globalThis.document,rows=[];
  const element=()=>({dataset:{},children:[{},{},{}],gone:false,append(){},prepend(){},remove(){this.gone=true;},set innerHTML(v){}});
  globalThis.document={createElement:()=>{const node=element();rows.push(node);return node;}};
  try{
    installFeedback(element());
    const ctx={clock:()=>at('14:00'),loading:()=>true,fpv:{}};
    for(const [text,want] of [['三點泡茶，三點散步','已安排 ・ 15:00 泡茶；這件事不能指定時間，沒有安排'],['三點散步','這件事不能指定時間，沒有安排']]){
      const {ticket}=runPlan(understand(text).steps,ctx);
      t.mock.timers.tick(600);
      const row=rows.at(-1);
      assert.equal(row.children[0].textContent,want);
      t.mock.timers.tick(6000);assert.equal(row.gone,false,'there to be read');
      t.mock.timers.tick(2000);assert.equal(row.gone,true,text);
    }
  }finally{globalThis.document=saved;}
});
