import test from 'node:test';
import assert from 'node:assert/strict';
import {useStorage,edited,episodes,skip,remove,move,add,reset,keyOf,KEY} from './day_edits.js';
import {listing,asksForDay,nameOf,SAY} from './day_view.js';
import {storyDay,storyAt} from './owner_life.js';
import {understand} from './companion.js';
import {createAfterSet} from './after_set.js';
import {covers} from './activity_plan.js';
import {createWander} from './owner_wander.js';

const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
// 15:30 in Taipei on 12/24.
const NOW=Date.parse('2026-12-24T07:30:00Z'),TOMORROW=NOW+86400000;
const at=(id,hour)=>keyOf(storyDay.find(r=>r[1]===id&&(hour==null||r[0]===hour)));
const fresh=()=>{const s=memory();useStorage(()=>s);return s;};

test('with no edit the day is the routine itself',()=>{
  fresh();
  assert.equal(edited(storyDay,NOW),storyDay);
  assert.equal(storyAt(NOW)[1],'pad');
});
test('skip, move, remove and add change what the life day follows, and only that day',()=>{
  fresh();
  skip(at('pad'),true,NOW);
  assert.equal(storyAt(NOW)[1],'balcony');
  skip(at('pad'),false,NOW);
  assert.equal(edited(storyDay,NOW),storyDay,'恢復 leaves no edit behind');
  move(at('tv'),15.5,NOW);
  assert.equal(storyAt(NOW)[1],'tv');
  assert.equal(storyAt(TOMORROW)[1],'pad','tomorrow is as usual');
  remove(at('tv'),NOW);
  assert.equal(storyAt(NOW)[1],'pad');
  add('cook','下廚',15.5,NOW);
  assert.equal(storyAt(NOW)[1],'cook');
  reset(NOW);
  assert.equal(edited(storyDay,NOW),storyDay);
});
test('the edit survives a reload and a blocked store does not break anything',()=>{
  const s=fresh();
  skip(at('pad'),true,NOW);
  useStorage(()=>s);   // a new page on the same device
  assert.equal(storyAt(NOW)[1],'balcony');
  assert.ok(s.getItem(KEY).includes('2026-12-24'));
  useStorage(()=>{throw new Error('blocked');});
  skip(at('pad'),true,NOW);
  assert.equal(storyAt(NOW)[1],'balcony');
  s.setItem(KEY,'{broken');useStorage(()=>s);
  assert.equal(storyAt(NOW)[1],'pad');
});
test('the list says what is past, running and next',()=>{
  fresh();
  const rows=listing(NOW,'pad'),one=state=>rows.find(r=>r.state===state);
  assert.equal(one('now').id,'pad');assert.equal(one('next').id,'stretch');
  assert.ok(rows.filter(r=>r.state==='past').length>5);
  assert.equal(listing(NOW,null).find(r=>r.id==='pad').state,'due');
  assert.equal(episodes(storyDay,NOW).length,storyDay.length);
});
test('names keep their Chinese, and every said command is understood',()=>{
  assert.equal(nameOf('看 iPad Browsing the iPad'),'看 iPad');
  assert.equal(nameOf('起床 Up quietly'),'起床');
  for(const text of Object.values(SAY))assert.ok(understand(text).steps,text);
});
test('it opens by voice, and other talk about today does not',()=>{
  for(const text of ['今天的安排','打開今天的安排','看一下今天行程','今天有什麼安排？'])assert.ok(asksForDay(text),text);
  for(const text of ['今天做了什麼','今天做什麼運動','安排一下明天','今天天氣'])assert.ok(!asksForDay(text),text);
});
test('after a set he leaves to the list what the list does itself',()=>{
  const started=[],planned=new Set(['towel','drink']);
  const after=createAfterSet({clock:()=>NOW,doc:null,run:{planned:s=>planned.has(s),start:s=>(started.push(s),true),
    busy:()=>false,stop(){},lost:()=>false}});
  after.begin();
  assert.deepEqual(started,['pet']);
  planned.clear();after.cancel();after.begin();
  assert.deepEqual(started,['pet','towel']);
});
test('after a set nothing breaks off what the list does next',()=>{
  const it=(kind,state)=>({step:{kind},state});
  const only=[it('area','now')];
  assert.deepEqual(['towel','drink','pet'].map(k=>covers(only,k)),[false,false,false]);
  const water=[it('area','now'),it('drink','wait')];
  assert.deepEqual(['towel','drink','pet'].map(k=>covers(water,k)),[false,true,true]);
  // The list may already have started the next step when the after-set looks again.
  assert.equal(covers([it('area','done'),it('tv','now')],'pet'),true);
  assert.equal(covers([it('tv','done'),it('area','now'),it('yoga','wait')],'drink'),true);
  assert.equal(covers([it('tv','done'),it('area','now')],'pet'),false);
});
test('an earlier bedtime is the end of the evening: the brushing comes before it, nothing gets him up',()=>{
  fresh();
  const at=t=>Date.parse('2026-12-24T'+t+':00+08:00'),id=t=>storyAt(at(t))[1];
  move(keyOf(storyDay.find(r=>r[1]==='sleep')),21.5,at('21:20'));
  assert.deepEqual(['21:20','21:34','21:50','23:59'].map(id),['brush','sleep','sleep','sleep']);
  assert.equal(listing(at('21:34'),'sleep').findLast(r=>r.id==='brush').hour,21.25);
  // Left to himself from then on he stays in bed, though the usual lights out is 21:45 or later.
  let now=at('21:20');
  const wander=createWander({select:storyAt,clock:()=>now});wander.begin();
  const did=[];
  for(let i=0;i<3600;i+=5){now+=5000;wander.tick(5,{ready:true,doing:true});if(wander.item.id!==did.at(-1))did.push(wander.item.id);}
  assert.equal(did.at(-1),'sleep');assert.equal(did.filter(d=>d==='sleep').length,1,did.join(' '));
  // Bed before the evening television: it is left out rather than getting him up.
  move(keyOf(storyDay.find(r=>r[1]==='sleep')),19.75,at('12:00'));
  assert.deepEqual(['19:40','20:30','22:00'].map(id),['brush','sleep','sleep']);
  // What the owner adds himself after bedtime stays.
  add('tv','看電視',23,at('12:00'));
  assert.equal(id('23:10'),'tv');
});
test('after midnight, edits to the coming day leave last night alone',()=>{
  const now=Date.parse('2026-12-24T00:30:00+08:00'),sleep=keyOf(storyDay.find(r=>r[1]==='sleep'));
  for(const edit of [()=>add('tv','看電視',23.5,now),()=>skip(sleep,true,now),()=>move(sleep,20,now)]){
    fresh();edit();
    assert.equal(storyAt(now)[1],'sleep');
    assert.equal(storyAt(now+3.5*3600000)[1],'sleep');
  }
});
test('a later bedtime keeps the brushing just before bed; the quiet row before fills the gap',()=>{
  fresh();
  const at=t=>Date.parse('2026-12-24T'+t+':00+08:00'),id=t=>storyAt(at(t))[1];
  move(keyOf(storyDay.find(r=>r[1]==='sleep')),22.5,at('21:00'));
  assert.deepEqual(['21:50','22:10','22:20','22:40'].map(id),['tv','tv','brush','sleep']);
});
test('the earliest 熄燈 counts when one is added before the routine one',()=>{
  fresh();
  const at=t=>Date.parse('2026-12-24T'+t+':00+08:00'),id=t=>storyAt(at(t))[1];
  add('sleep','熄燈',21.5,at('21:00'));
  assert.deepEqual(['21:20','21:40','21:50','22:10'].map(id),['brush','sleep','sleep','sleep']);
});
test('恢復 on a row the bedtime leaves out brings it back',()=>{
  fresh();
  const now=Date.parse('2026-12-24T12:00:00+08:00'),tv=keyOf(storyDay.find(r=>r[1]==='tv'));
  move(keyOf(storyDay.find(r=>r[1]==='sleep')),19.5,now);
  const state=()=>listing(now,'').find(r=>r.key===tv).state;
  assert.equal(state(),'skip');
  skip(tv,false,now);
  assert.notEqual(state(),'skip');
  assert.equal(storyAt(now+8.2*3600000)[1],'tv');
  // Skipped by him before the bedtime moved: one 恢復 is still enough.
  fresh();
  skip(tv,true,now);move(keyOf(storyDay.find(r=>r[1]==='sleep')),19.5,now);skip(tv,false,now);
  assert.notEqual(state(),'skip');
});

test('a damaged day plan is read without the bad entries, never thrown on',()=>{
  const s=fresh();
  const day=new Date(NOW+8*3600000).toISOString().slice(0,10);
  add('tv','看電視',15.5,NOW);
  const saved=JSON.parse(s.getItem(KEY));
  saved.added.push(null,{},{key:'x',hour:'noon',id:'tv'});
  s.setItem(KEY,JSON.stringify(saved));
  useStorage(()=>s);   // a reload
  assert.ok(episodes(storyDay,NOW).some(e=>e.added));
  assert.equal(episodes(storyDay,NOW).filter(e=>e.added).length,1,day);
  assert.doesNotThrow(()=>edited(storyDay,NOW));
});

test('the frame loop goes on past an error in the household',async()=>{
  const {readFileSync}=await import('node:fs');
  const page=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const loop=page.slice(page.indexOf('function loop(now=0'),page.indexOf('setAnimationLoop(loop)'));
  for(const call of ['play.tick(dt)','runtimeBrain.update(dt)','care?.tick(dt)','games?.tick(dt)','fpv?.update(dt)','care?.render()'])
    assert.ok(loop.includes('()=>'+call),call+' is not guarded');
});
