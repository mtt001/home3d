// The day around requests: no minutes of TV at dawn, planned tea and rubbish follow, a booked tea is made once.
import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {book} from './nl_timed.js';
import {useStorage,episodes,remove,skip,move} from './day_edits.js';
import {createLife,storyAt,storyDay} from './owner_life.js';
import {HOUSE} from './life_house.js';

const at=t=>Date.parse('2027-01-04T'+t+(t.length>5?'':':00')+'+08:00');
const LASTS={tea:36,juice:52,facewash:24,brew:44};
/** His day from `from` to `to`; acts: [time, what to say or do]. Returns what he set out to do. */
function day(from,to,acts=[],wander=null){
  const kept=new Map();useStorage(()=>({getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)}));
  const saved=[globalThis.window,globalThis.document,Date.now],begun=[];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  let now=at(from);Date.now=()=>now;
  try{
    const life=createLife({select:storyAt,wander,host:{append(){},dataset:{}},clock:()=>now,
      begin:id=>{begun.push([id,now]);return {id,path:[],lasts:HOUSE[id]?.lasts??LASTS[id]};},stop(){}});
    life.open();
    const list=acts.map(([t,a])=>[at(t),a]);
    for(;now<at(to);){
      while(list.length&&list[0][0]<=now){
        const a=list.shift()[1];
        if(typeof a==='function')a(life);
        else if(a.startsWith('ask '))assert.ok(life.ask(a.slice(4)),a);
        else assert.ok(book(understand(a).steps[0],now).say,a);
      }
      now+=500;life.settle();life.tick(.5,true,false);
    }
  }finally{[globalThis.window,globalThis.document,Date.now]=saved;}
  return begun;
}
const ids=(begun,from,to)=>begun.filter(([,t])=>t>=at(from)&&t<at(to)).map(([id])=>id);
const count=(begun,id)=>begun.filter(b=>b[0]===id).length;

test('a job booked at the minute of a dawn row leaves no minutes of TV',()=>{
  for(const [text,from,to] of [['早上五點三十二分刷牙','05:33','05:40'],['早上五點三十六分洗臉','05:36','05:40'],['早上六點十五分泡咖啡','06:15','06:30']]){
    const begun=day('05:00','06:40',[['05:01',text]]);
    assert.ok(!ids(begun,from,to).includes('tv'),text+' '+ids(begun,from,to));
  }
});
const asks=(h,m,n)=>Array.from({length:n},(_,i)=>{const s=h*3600+m*60+i*150;
  return [String(Math.floor(s/3600)).padStart(2,'0')+':'+String(Math.floor(s/60)%60).padStart(2,'0'),'ask '+(i%2?'pad':'read')];});
test('requests running over tea time or 19:54: the tea and the rubbish follow, once',()=>{
  const tea=day('15:10','15:50',asks(15,16,7));
  assert.equal(count(tea,'tea'),1,String(tea.map(b=>b[0])));
  assert.ok(tea.find(b=>b[0]==='tea')[1]>=at('15:30'));
  const trash=day('19:45','20:20',asks(19,53,5));
  assert.equal(count(trash,'trash'),1,String(trash.map(b=>b[0])));
});
test('a workout of his own does not cut a booked tea off, so it is not begun twice',()=>{
  let item=null;
  const wander={get row(){return null;},get item(){return item;},stop(){},done(){},begin(){},refused(){}};
  const begun=day('14:40','15:10',[['14:41','下午三點泡茶'],['15:00',()=>{item=null;}],
    ['15:00',()=>{item={kind:'workout'};}],['15:03',()=>{item=null;}]],wander);
  assert.equal(count(begun,'tea'),1,String(begun.map(b=>b[0])));
});

const edit=(id,how,...a)=>()=>how(episodes(storyDay,Date.now()).find(e=>e.row[1]===id&&!e.once&&e.row[0]>=12).key,...a);
test('owed tea or rubbish follows 今天的安排: removed or skipped is not made, moved only at its new time',()=>{
  const covered=(id,from,to,how,at_,...a)=>day(from,to,[...asks(...at_,7).slice(0,id==='tea'?7:5),[id==='tea'?'15:24':'19:58',edit(id,how,...a)]].sort((x,y)=>x[0].localeCompare(y[0])));
  for(const how of [remove,skip]){
    assert.equal(count(covered('tea','15:10','16:00',how,[15,16]),'tea'),0,how.name);
    assert.equal(count(covered('trash','19:45','20:30',how,[19,53]),'trash'),0,how.name);
  }
  const moved=covered('tea','15:10','16:30',move,[15,16],16.2);
  assert.equal(count(moved,'tea'),1);assert.ok(moved.find(b=>b[0]==='tea')[1]>=at('16:12'));
});
test('one request over tea time, the tea removed meanwhile: none',()=>{
  const begun=day('15:10','15:40',[['15:17','ask read'],['15:19',edit('tea',remove)]]);
  assert.equal(count(begun,'tea'),0,String(begun.map(b=>b[0])));
});
test('owed tea once begun is done: a request that cuts it off does not bring it back',()=>{
  const begun=day('15:10','16:00',[...asks(15,16,7),['15:34:10','ask read']]);
  assert.equal(count(begun,'tea'),1,String(begun.map(b=>b[0])));
});
test('two dawn bookings: one face washing',()=>{
  const begun=day('05:00','06:00',[['05:01','早上五點三十二分刷牙'],['05:02','早上五點三十六分洗臉']]);
  assert.equal(count(begun,'facewash'),1,String(begun.map(b=>b[0])));
  assert.equal(count(begun,'brush'),1);
});
test('an owed job does not cross the night or wake him',()=>{
  const begun=day('15:10','23:00',[...asks(15,16,7),['15:32',edit('sleep',move,15.5)]]);
  assert.ok(!ids(begun,'15:34','23:00').includes('tea'),String(begun.map(b=>b[0])));
});
