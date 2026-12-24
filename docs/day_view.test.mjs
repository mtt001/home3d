import test from 'node:test';
import assert from 'node:assert/strict';
import {useStorage,edited,episodes,skip,remove,move,add,reset,keyOf,KEY} from './day_edits.js';
import {listing,asksForDay,nameOf,SAY} from './day_view.js';
import {storyDay,storyAt} from './owner_life.js';
import {understand} from './companion.js';
import {createAfterSet} from './after_set.js';
import {covers} from './activity_plan.js';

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
