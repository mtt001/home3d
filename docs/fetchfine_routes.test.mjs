import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./dog_brain.js',import.meta.url),'utf8');
function extract(name){
  const start=source.indexOf('  function '+name+'(');
  return source.slice(start,source.indexOf('\n  }',start)+4).trim();
}
function setup(){
  const room={owner:{x:0,y:0,yaw:0}},a={item:{x:-50,y:0,angle:0},speed:50,clock:5,state:'walk',
    ownerStopSince:0,life:{kind:'window'},nextAction:'life'};
  const stop=Function('room','routine','stoodX','stoodY','bodyGap','pointSegmentDistance','clamp','wrap','life',
    'return ('+extract('ownerStops')+')')(room,null,0,0,()=>100,()=>0,(x,l,h)=>Math.max(l,Math.min(h,x)),x=>x,null);
  return {a,stop};
}
test('a blocked life errand gets six seconds of slow passage',()=>{
  const {a,stop}=setup();
  assert.equal(stop(a,{x:0,y:0},.1),false);
  assert.equal(a.ownerSqueezeUntil,11);
  assert.ok(a.speed<=18);
});
test('shelter and chase discard an inherited squeeze',()=>{
  for(const kind of ['shelter','chase']){
    const {a,stop}=setup();
    a.ownerSqueezeUntil=20;a.state=kind==='chase'?'chase':'walk';a.life={kind};a.speed=70;
    assert.equal(stop(a,{x:0,y:0},.1),false);
    assert.equal(a.ownerSqueezeUntil,null);assert.equal(a.speed,70);
  }
});
test('a new route clears the meal wait and the old squeeze',()=>{
  const route=Function('apart','findPath','nearestFree','CELL','return ('+extract('setRoute')+')')
    (p=>p,()=>[{x:10,y:0}],()=>null,20);
  const a={item:{x:0,y:0},mealWaitAt:{x:1,y:2},ownerSqueezeUntil:20,random:()=>.5};
  assert.ok(route(a,{x:10,y:0}));
  assert.equal(a.mealWaitAt,null);assert.equal(a.ownerSqueezeUntil,null);
});
