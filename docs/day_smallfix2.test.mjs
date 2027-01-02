// The day around requests: no minutes of TV at dawn, planned tea and rubbish follow, a booked tea is made once.
import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {book} from './nl_timed.js';
import {useStorage} from './day_edits.js';
import {createLife,storyAt} from './owner_life.js';
import {HOUSE} from './life_house.js';

const at=t=>Date.parse('2027-01-04T'+t+':00+08:00');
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
