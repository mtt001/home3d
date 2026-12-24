import test from 'node:test';
import assert from 'node:assert/strict';
import {createQualityGuard} from './journey_quality.js';
import {validateJourneyPreferences,routeFromQuery} from './journey_preferences.js';
import {preloadStreamTiles,streamedTile} from './layers/stream.js';

function run(guard,from,to,step){for(let t=from;t<=to;t+=step)guard.sample(t);}
test('quality drops only after five continuous seconds below 30 fps (after the warm-up)',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,50,8000,50);                   // fast frames through the warm-up and beyond
  run(guard,8016,9008,16);                 // a fast second
  run(guard,9058,13058,50);                // four slow seconds
  assert.equal(drops,0);
  run(guard,13108,14158,50);               // the fifth slow second
  assert.equal(drops,1);assert.equal(guard.reduced,true);
  guard.reset();assert.equal(guard.reduced,false);
});
test('a slow opening (tile streaming) does not trip the drop',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,100,7900,100);                 // 10 fps for the first 8 s
  assert.equal(drops,0);
  run(guard,8000,14000,16);                // then a healthy device
  assert.equal(drops,0);
});
test('a genuinely slow device still drops, five seconds after the warm-up',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,100,14000,100);                // 10 fps throughout
  assert.equal(drops,1);
});
test('a backgrounded tab (one huge frame gap) is not counted as slow',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,16,9000,16);
  guard.sample(69000);                     // resumed after a minute
  run(guard,69016,72000,16);
  assert.equal(drops,0);
});
test('a stall in the middle of a healthy walk breaks the slow streak',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,16,9000,16);
  run(guard,9100,12100,100);               // three slow seconds
  run(guard,12116,14000,16);               // healthy again resets the streak
  run(guard,14100,17100,100);              // three more slow seconds
  assert.equal(drops,0);
});
test('preferences validate stored values and route links use numbers 1 to 3',()=>{
  assert.deepEqual(validateJourneyPreferences({route:2,access:'stairs',speed:'20',camera:'follow',time:'dusk',sound:true}),
    {route:'2',access:'stairs',speed:'20',camera:'follow',time:'dusk',sound:true});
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
test('paused or scrubbed frames are not measured: slow seek frames never trip the drop',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,16,9000,16);
  // 20 s of paused / scrubbing frames at 5 fps: the player calls interrupt() instead of sample().
  for(let t=9100;t<29100;t+=200)guard.interrupt(t);
  assert.equal(drops,0);
  // Resuming playback: tiles still streaming after the jump are slow for a moment (settle window), then healthy.
  run(guard,29300,31200,200);
  run(guard,31216,40000,16);
  assert.equal(drops,0);
});
test('a seek in the middle of a slow stretch breaks the streak, a real slow device still drops afterwards',()=>{
  let drops=0,guard=createQualityGuard(()=>drops++);
  guard.sample(0);
  run(guard,16,9000,16);
  run(guard,9100,12100,100);               // three slow seconds
  guard.interrupt(12150);                  // the viewer scrubs the slider
  run(guard,12250,16100,100);              // settle (2 s) + 1.9 slow s counted: not enough
  assert.equal(drops,0);
  run(guard,16200,22500,100);              // sustained slow playback: drops
  assert.equal(drops,1);
});
test('the player measures playing frames only',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/wasPlaying&&!seekView&&!load\.slow\)quality\.sample\(performance\.now\(\)\);else quality\.interrupt\(performance\.now\(\)\)/);
});
