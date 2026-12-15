import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyHistory,formatJourneyDuration} from './journey_history.js';
test('completed journeys persist newest first, cap at ten and clear',()=>{
 const store=new Map(),storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const history=createJourneyHistory(()=>storage);
 for(let i=0;i<12;i++)history.add({date:'2026-12-15T00:00:00Z',route:'路線'+i,access:'lift',metres:4000,seconds:3600});
 const restored=createJourneyHistory(()=>storage);
 assert.equal(restored.list().length,10);assert.equal(restored.list()[0].route,'路線11');
 restored.clear();assert.deepEqual(createJourneyHistory(()=>storage).list(),[]);
});
test('invalid records and unavailable storage are safe',()=>{
 const h=createJourneyHistory(()=>{throw Error('blocked');});
 assert.equal(h.add({}),false);assert.deepEqual(h.list(),[]);
 assert.equal(formatJourneyDuration(3661),'1 小時 1 分 1 秒');
});
