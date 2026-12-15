import test from 'node:test';
import assert from 'node:assert/strict';
import {createQualityGuard} from './journey_quality.js';
import {validateJourneyPreferences,routeFromQuery} from './journey_preferences.js';
import {preloadStreamTiles,streamedTile} from './layers/stream.js';

test('quality drops only after five continuous seconds below 30 fps',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  for(let t=50;t<=4000;t+=50)guard.sample(t);
  assert.equal(drops,0);
  for(let t=4016;t<=5008;t+=16)guard.sample(t);
  for(let t=5058;t<=9058;t+=50)guard.sample(t);
  assert.equal(drops,0);
  for(let t=9108;t<=10158;t+=50)guard.sample(t);
  assert.equal(drops,1);assert.equal(guard.reduced,true);
  guard.reset();assert.equal(guard.reduced,false);
});
test('preferences validate stored values and route links use numbers 1 to 3',()=>{
  assert.deepEqual(validateJourneyPreferences({route:2,access:'stairs',speed:'20',camera:'wide',time:'dusk',sound:true}),
    {route:'2',access:'stairs',speed:'20',camera:'wide',time:'dusk',sound:true});
  assert.equal(validateJourneyPreferences({route:'99',speed:'bad'}).route,'0');
  assert.equal(routeFromQuery(new URLSearchParams('journey=1&route=3')),'2');
  assert.equal(routeFromQuery(new URLSearchParams('route=3')),null);
});
test('preload retries twice and attaches cached tiles synchronously',async()=>{
  class Group{constructor(){this.children=[];}add(o){this.children.push(o);}remove(o){this.children=this.children.filter(x=>x!==o);}}
  let attempts=0;const progress=[];
  const context={THREE:{Group},loadTile:async()=>{if(++attempts<3)throw Error('offline');return {ok:true};}};
  const lease=await preloadStreamTiles(context,['a'],{onProgress:(n,total)=>progress.push([n,total])});
  const tile=streamedTile(context,{key:'a'},data=>({ok:data.ok}),()=>{});
  assert.equal(attempts,3);assert.deepEqual(progress,[[0,1],[1,1]]);
  assert.equal(tile.children[0].ok,true);
  tile.release();lease.release();
});
