import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./dog_brain.js',import.meta.url),'utf8');
const fn=source.slice(source.indexOf('  function ownerStops('),source.indexOf('  // How near the other dog'));
function setup(){
  const room={owner:{x:0,y:0,yaw:0}},a={item:{x:-50,y:0,angle:0},speed:50,clock:0,state:'walk',reserved:{},asked:true,path:[{}]};
  const segment=(x,y,ax,ay,bx,by)=>{
    const t=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2||1)));
    return Math.hypot(x-ax-t*(bx-ax),y-ay-t*(by-ay));
  };
  const stop=Function('room','routine','stoodX','stoodY','bodyGap','pointSegmentDistance','clamp','wrap','life',
    'return ('+fn.trim()+')')(room,null,0,0,p=>Math.abs(p.x)-19,segment,
      (x,l,h)=>Math.max(l,Math.min(h,x)),x=>x,null);
  return {room,a,stop};
}
test('waiting releases a reserved seat and walking out is allowed',()=>{
  const {a,stop}=setup();
  assert.equal(stop(a,{x:0,y:0},.1),true);
  a.clock=4.1;
  assert.equal(stop(a,{x:0,y:0},.1),true);
  assert.equal(a.reserved,null);
  a.item.x=-25;a.clock=5;
  assert.equal(stop(a,{x:0,y:0},.1),false);
});
test('hold lasts 0.6 seconds and release requires 38 cm clearance',()=>{
  const {a,stop}=setup();
  assert.equal(stop(a,{x:0,y:0},.1),true);
  a.item.y=40;a.clock=.3;
  assert.equal(stop(a,{x:0,y:40},.1),true);
  a.item.y=34;a.clock=.7;
  assert.equal(stop(a,{x:0,y:34},.1),true);
  a.item.y=40;a.clock=.8;
  assert.equal(stop(a,{x:0,y:40},.1),false);
});
test('a second failed wait permits one slow passage',()=>{
  const {a,stop}=setup();
  stop(a,{x:0,y:0},.1);a.clock=4.1;stop(a,{x:0,y:0},.1);
  a.clock=7;stop(a,{x:0,y:0},.1);
  a.clock=11.1;
  assert.equal(stop(a,{x:0,y:0},.1),false);
  assert.ok(a.ownerSqueezeUntil>a.clock);
  assert.ok(a.speed<=18);
});
test('leaving the bowl releases the wait immediately',()=>{
  const block=source.slice(source.indexOf('      if(a.mealWaitAt&&'),source.indexOf('      if(a.item.visible===false){pose.activity'));
  const run=Function('a','room','dist2',block);
  const a={mealWaitAt:{x:0,y:0},clock:12,until:24};
  run(a,{owner:{x:100,y:0}},(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2);
  assert.equal(a.mealWaitAt,null);assert.equal(a.until,12);
});
test('failed eater searches are limited to twice a second',()=>{
  const block=source.slice(source.indexOf('          if(a.ownerMealSearchAt>'),source.indexOf('          const spot=apart(a,',source.indexOf('          if(a.ownerMealSearchAt>')));
  const run=Function('a','search','for(let i=0;i<20;i++){a.clock=i/20;'+block+'search();}');
  let count=0;run({},()=>count++);
  assert.equal(count,2);
});
test('a guide route clears the previous owner wait',()=>{
  const block=source.slice(source.indexOf('  function setGuideRoute('),source.indexOf('  function setGuideProgress('));
  const a={item:{id:'dog'},ownerStopSince:2,mealWaitAt:{},ownerSqueezeUntil:5};
  const fresh=source.match(/  function freshWay\(a\)\{.*\}\n/)[0];
  const run=Function('agents',fresh+'return ('+block.trim()+')')([a]);
  run('dog',null);
  assert.equal(a.ownerStopSince,null);assert.equal(a.mealWaitAt,null);
  assert.equal(a.ownerSqueezeUntil,null);
});
test('an eater against the owner is moved out',()=>{
  const start=source.indexOf("        if(a.state==='eat'&&!a.play&&bodyGap");
  const block=source.slice(start,source.indexOf('        const near=',start));
  let moved=0;
  const run=Function('agents','bodyGap','standing','owner','apart','dist2','setRoute',
    'for(const a of agents){'+block+'}');
  const a={state:'eat',clock:2,item:{x:0,y:0}};
  run([a],()=>0,{x:0,y:0},{yaw:0},()=>({x:80,y:0}),
    (p,q)=>(p.x-q.x)**2+(p.y-q.y)**2,()=>{moved++;return true;});
  assert.equal(moved,1);assert.equal(a.nextAction,'wander');
});
test('a new command, a guide target and a rebuild all forget the old wait',()=>{
  assert.match(source,/function playCommand\(id\)\{[\s\S]{0,260}freshWay\(a\)/);
  assert.match(source,/function setGuideTarget\([\s\S]{0,160}freshWay\(a\)/);
  const a={ownerStopSince:1,mealWaitAt:{},ownerSqueezeUntil:9,failedOwnerWaits:1};
  Function('a',source.match(/  function freshWay\(a\)\{.*\}\n/)[0]+'freshWay(a)')(a);
  assert.deepEqual(a,{ownerStopSince:null,mealWaitAt:null,ownerSqueezeUntil:null,failedOwnerWaits:0});
});

test('a dog approaching from behind waits while he works at the bin',()=>{
  const {room,a,stop}=setup();
  room.ownerActivity={id:'trash',afoot:true};
  room.hour=19;
  a.asked=false;
  a.reserved=null;
  assert.equal(stop(a,{x:0,y:0},1/60),true);
  assert.equal(a.speed,0);
  room.ownerPath=[{x:1,y:1}];
  assert.equal(stop(a,{x:0,y:0},1/60),false);
});
