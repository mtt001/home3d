import test from 'node:test';
import assert from 'node:assert/strict';
import {createWander,choices,openingScene,installIdleLife,IDLE_START,STANDING_START,COMPANY_START,STOPPED_START} from './owner_wander.js';
import {returnTime} from './life_remote.js';
import {createLife,storyAt} from './owner_life.js';

const at=(h,m=0)=>Date.UTC(2026,11,23,h-8,m);
function dom(){
  const handlers={};
  globalThis.window={addEventListener:(k,f)=>handlers[k]=f};
  globalThis.document={createElement:()=>({style:{}})};
  return handlers;
}
test('he starts after three minutes without a command',()=>{
  dom();
  const life=createLife({host:{append(){},dataset:{}},select:()=>[20,'tv','TV'],begin:id=>({id}),stop(){}});
  for(let i=0;i<IDLE_START-1;i++)life.tick(1,true,false);
  assert.equal(life.active,false);
  life.tick(1,true,false);assert.equal(life.active,true);
});
test('seen standing there he starts within ten seconds, and half a minute after being told to stop',()=>{
  dom();
  for(const wait of [STANDING_START,STOPPED_START]){
    const life=createLife({host:{append(){},dataset:{}},select:()=>[20,'tv','TV'],begin:id=>({id}),stop(){},patience:()=>wait});
    for(let i=0;i<wait-1;i++)life.tick(1,true,false);
    assert.equal(life.active,false);
    life.tick(1,true,false);assert.equal(life.active,true);
  }
  assert.ok(STANDING_START<=10&&STOPPED_START<=30);
});
test('petting a dog does not use up the short wait: he stays a while with her afterwards',()=>{
  dom();
  const life=createLife({host:{append(){},dataset:{}},select:()=>[20,'tv','TV'],begin:id=>({id}),stop(){},patience:()=>COMPANY_START});
  for(let i=0;i<60;i++)life.tick(1,'wait',false);
  for(let i=0;i<COMPANY_START-1;i++)life.tick(1,true,false);
  assert.equal(life.active,false);
  life.tick(1,true,false);assert.equal(life.active,true);
});
test('a dog asking him to play does not restart the three minutes, it only holds the start',()=>{
  dom();
  const life=createLife({host:{append(){},dataset:{}},select:()=>[20,'tv','TV'],begin:id=>({id}),stop(){}});
  for(let i=0;i<IDLE_START+20;i++)life.tick(1,i%20<5||i>=IDLE_START-5?'wait':true,false);
  assert.equal(life.active,false);
  life.tick(1,true,false);assert.equal(life.active,true);
});
test('by day he goes through TV, iPad, coffee, reading, a workout and the dogs, never the same twice running',()=>{
  let now=at(10),seen=[],busy=0;
  const job=id=>({start(){busy=30;return true;},busy:()=>busy-->0,stop(){busy=0;}});
  const w=createWander({select:storyAt,clock:()=>now,run:{workout:job(),play:job()}});
  w.begin();
  assert.equal(w.item.id,storyAt(now)[1],'the timetable leads');
  for(let i=0;i<9000;i++){
    now+=1000;const id=w.item.id;if(seen.at(-1)!==id)seen.push(id);
    w.tick(1,{ready:true,doing:true});
    if(seen.length>14)break;
  }
  for(const id of ['tv','pad','coffee','read','workout','play'])assert.ok(seen.includes(id),id+' in '+seen);
});
test('no workout and no ball game from 21:00 to 7:00, and at night he sleeps',()=>{
  for(const h of [21,21.5,22,6.5])assert.ok(choices(h).every(c=>!c.kind),h);
  for(const h of [23,2,5.5])assert.deepEqual(choices(h),[]);
  let now=at(1);
  const w=createWander({select:storyAt,clock:()=>now});
  w.begin();
  for(let i=0;i<2000;i++){now+=1000;w.tick(1,{ready:true,doing:true});assert.equal(w.item.id,'sleep');}
});
test('a new entry of the timetable takes over: the dogs get their dinner at 18:00',()=>{
  let now=at(17,50);
  const w=createWander({select:storyAt,clock:()=>now});
  w.begin();
  for(let i=0;i<620;i++){now+=1000;w.tick(1,{ready:true,doing:true});}
  assert.equal(w.item.id,'feed');
});
test('a tap ends it; a scene he was asked for holds three minutes, then he goes on with something else',()=>{
  const on=dom(),realNow=Date.now;
  let now=at(20);
  const wander=createWander({select:storyAt,clock:()=>now});
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>now,wander,begin:id=>({id}),stop(){}});
  life.toggle();life.tick(1,true,false);assert.ok(wander.on);
  on.pointerdown({type:'pointerdown',target:{closest:()=>null}});
  assert.equal(wander.on,false);assert.equal(life.active,false);
  assert.ok(life.ask('desk'));
  for(let i=0;i<170;i++){now+=1000;life.tick(1,true,false);}
  assert.equal(life.activity?.id,'desk');assert.equal(wander.on,false);
  for(let i=0;i<30;i++){now+=1000;life.tick(1,true,false);wander.tick(1,{doing:true,ready:false});}
  assert.ok(wander.on);assert.notEqual(life.activity?.id,'desk');
});
test('scenes that cannot be reached are skipped, and he gives up after a few',()=>{
  dom();
  const wander=createWander({select:storyAt,clock:()=>at(10)});
  let tried=0;
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>at(10),wander,begin(){tried++;return null;},stop(){}});
  life.toggle();
  for(let i=0;i<60;i++)life.tick(1,true,false);
  assert.ok(tried>2&&tried<8,tried);assert.equal(wander.on,false);
});
test('the overview opens life mode after three quiet minutes, not while something is open',()=>{
  let now=0,tick,ready=true,opened=0;const on={};
  installIdleLife({ready:()=>ready,open:()=>opened++,target:{addEventListener:(k,f)=>on[k]=f},every:f=>tick=f,now:()=>now});
  const run=s=>{for(let i=0;i<s;i++){now+=1000;tick();}};
  run(170);on.pointerdown();run(170);assert.equal(opened,0);
  on['home3d:command']();run(100);ready=false;run(100);ready=true;run(170);assert.equal(opened,0);
  run(15);assert.equal(opened,1);
});

// A wander stand-in: a sofa scene first, then whatever `kind` or `id` is set to.
function sofaLife(){
  dom();
  const item={id:'tv'};
  const seat={x:400,y:100,yaw:0};
  const wander={get item(){return item;},get row(){return item.kind?null:[0,item.id,item.id];},begin(){},refused(){},stop(){}};
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>at(10),wander,stop(){},
    begin:id=>({id,seat,end:{x:340,y:100},yaw:0,path:[]})});
  life.toggle();
  for(let i=0;i<90;i++)life.tick(1/30,true,false);
  assert.ok(life.sitting&&life.pose.weight>.99,'on the sofa');
  return {life,item};
}
test('off the sofa to a workout or the dogs he gets up with the pose, not in one frame',()=>{
  const {life,item}=sofaLife();
  item.kind=item.id='workout';
  let n=0;for(;n<90&&life.active;n++)life.tick(1/30,true,false);
  assert.ok(life.sitting,'still on the seat as he starts to get up');
  for(let i=0;i<Math.round(returnTime*30);i++){
    assert.ok(life.sitting&&life.pose.weight>.99,'he stays seated until the handset is down');
    life.tick(1/30,true,false);
  }
  assert.ok(Math.abs(life.pose.remoteReturn-returnTime)<1e-6);
  let up=0;for(;up<90&&life.sitting;up++)life.tick(1/30,true,false);
  assert.ok(up>12&&up<30,'frames on the seat while the pose goes: '+up);
});
test('a tap still takes him off the seat at once',()=>{
  const {life}=sofaLife();
  life.cancel();assert.equal(life.sitting,null);
});
test('staying on the seat for the next thing, the pose is never missing for a frame',()=>{
  const {life,item}=sofaLife();
  item.id='pad';
  for(let i=0;i<150;i++){life.tick(1/30,true,false);assert.ok(life.pose,'frame '+i);}
  assert.equal(life.pose.id,'pad');
});
test('beside a seat means open floor in front of it, never behind',async()=>{
  const {standBeside}=await import('./fpv_seats.js');
  const seat={x:0,y:0,yaw:0};   // faces -y
  assert.deepEqual(standBeside(()=>true,seat),{x:0,y:0});
  const front=standBeside((x,y)=>y<-45||y>5,seat);
  assert.ok(front.y<-45&&Math.hypot(front.x,front.y)<80,JSON.stringify(front));
  assert.equal(standBeside((x,y)=>y>5,seat),null);
});

test('an opened link finds him in the living room at any hour, then the timetable goes on (owner 12/24)',()=>{
  const living=['read','pad','tv','music','stretch','eat','sleep','wake'];
  for(let h=0;h<24;h+=.25){
    let now=at(0)+h*3600000;
    const w=createWander({select:storyAt,clock:()=>now});w.open();
    assert.ok(living.includes(w.row[1])||h>=21.75&&h<22,h+' '+w.row[1]);
    if(h>=22||h<5.5)assert.equal(w.row[1],'sleep');
  }
  assert.equal(openingScene([20,'tv','TV'],20),null);
});
test('by day he first plays with the dogs, then keeps to the timetable (owner 12/24)',()=>{
  const now=at(17,5);let loaded=false,ok=true,busy=true,asks=0,stops=0;
  const make=()=>{const w=createWander({select:storyAt,clock:()=>now,run:{play:{ready:()=>loaded,start(){asks++;return ok;},busy:()=>busy,stop(){stops++;busy=false;}}}});w.open();return w;};
  let w=make();
  assert.equal(w.item.kind,'play');
  for(let i=0;i<60;i++)w.tick(.1,{ready:true});
  assert.equal(asks,0,'waits while the dogs load');
  loaded=true;w.tick(.1,{ready:true});assert.equal(asks,1);
  w.tick(20,{ready:false});assert.equal(w.item.kind,'play');
  w.tick(30,{ready:false});assert.equal(stops,1);w.tick(.1,{ready:true});
  assert.equal(asks,1,'started once');assert.equal(w.row[1],'cook','then dinner is cooked');
  // No room to throw, or the dogs never come: something quiet in the living room, then the timetable.
  for(const never of [false,true]){
    asks=0;ok=false;loaded=!never;w=make();for(let i=0;i<200;i++)w.tick(.1,{ready:true,doing:true});
    assert.equal(asks,1,'one refusal, not a row of them');
    assert.equal(w.row[1],'tv');
    w.tick(100,{ready:true,doing:true});assert.equal(w.row[1],'tv','not cut short by the timetable');
    w.tick(60,{ready:true,doing:true});assert.equal(w.row[1],'cook');
  }
  // No ball games while the neighbours sleep, nor when he goes to bed early.
  const play={start:()=>true,busy:()=>true,stop(){}};
  const night=createWander({select:storyAt,clock:()=>at(21,10),run:{play}});night.open();
  assert.notEqual(night.item.kind,'play');
  const early=createWander({select:()=>[20,'sleep','睡覺'],clock:()=>at(20,30),run:{play}});early.open();
  assert.equal(early.row[1],'sleep');
  assert.equal(openingScene([21.75,'brush','刷牙'],21.8),null);
});
