import test from 'node:test';
import assert from 'node:assert/strict';
import {read,split,createPlans,LINGER} from './activity_plan.js';
import {understand} from './companion.js';
import {match} from './voice_match.js';
import {guardedSpeech,speechGuard} from './voice_safety.js';
import {command} from './command_feedback.js';

const interpret=(t,d)=>speechGuard(t)==='meal'?{options:guardedSpeech([t]).choices,error:'誰要吃飯？'}:understand(t,d);
function resolve(said){
  const g=guardedSpeech(said,match,interpret);if(g)return g;
  for(const t of said){const r=interpret(t);if(r.steps)return {result:r};}
  return match(said,interpret)||{};
}
const readers={interpret,resolve};
const D=['M','S','B','B'];
const tokens=text=>(read(text,readers)??resolve([text]).result)?.steps?.map(s=>s.unclear?'?':s.kind+(s.dog!=null&&s.kind!=='walk'?':'+D[s.dog]:'')).join(' ')||'-';

// Written before the planner was finished, scored once: 54 of 60 (36 before it). Not tuned on.
const BLIND=`
帶兩隻狗去散步回來擦腳再餵牠們	walk meal:B
遛完狗回來餵牠們吃飯	walk meal:B
先散步，回家後喝水	walk drink
大家去散步然後回來幫牠們梳毛	walk groom:B
先喝水然後打太極	drink taichi
喝杯水再做伸展	drink stretch
打完太極喝水	taichi drink
做完瑜伽去看書	yoga read
洗完碗去澆花	wash balcony
洗完碗去澆花然後看電視	wash balcony tv
澆花然後洗碗再看電視	balcony wash tv
先煮飯再吃飯最後洗碗	cook eat wash
吃完飯洗碗	eat wash
吃飽飯後刷牙然後睡覺	eat brush sleep
刷牙完去睡覺	brush sleep
泡咖啡，看報紙	brew read
先泡咖啡然後坐著看書	brew read
喝完咖啡去用電腦	brew desk
用電腦之後起來拉筋	desk stretch
看一下電視接著做八段錦	tv baduanjin
運動完喝水然後摸摸瑪吉	workout drink pet:M
超慢跑完叫莎拉過來	workout call:S
瑪吉過來然後坐下再叫一聲	call:M sit:M bark:M
叫莎拉過來坐下再趴下	call:S sit:S down:S
帶莎拉去陽台再叫她回來	room:S call:S
叫瑪吉上沙發然後關燈	sofa:M off
幫莎拉擦腳再幫瑪吉擦腳	wipe:S wipe:M
幫瑪吉梳毛，然後摸摸她	groom:M pet:M
餵牠們，然後自己吃飯	meal:B eat
先餵狗再煮飯	meal:B cook
自己吃完飯再餵兩隻狗	eat meal:B
他先去洗碗再看電視	wash tv
主人先喝水，再接電話	drink phone
先聽音樂然後整理一下再看書	music ? read
先看iPad再聽音樂	pad music
開窗然後做瑜伽	window yoga
拉上窗簾再關燈睡覺	curtain off sleep
打開電視然後餵狗	power meal:B
關掉電視去刷牙	power brush
換睡衣刷牙睡覺	outfit brush sleep
先換衣服再去散步	? walk
丟球，然後叫牠們回來坐下	fetch:B call:B sit:B
陪牠們玩球完餵飯	fetch:B meal:B
找球球然後摸摸牠們	search:B pet:B
轉一圈再坐下再趴下	spin:B sit:B down:B
瑪吉去玩玩，莎拉坐下	romp:M sit:S
拿牛奶喝完去看書	fridge read
先去開冰箱然後煮飯接著吃飯	fridge cook eat
喝水順便澆花	drink balcony
看完書關燈	read off
先做體操再喝水再看電視	workout drink tv
散步、喝水、看電視	walk drink tv
瑪吉	-
把拔回來了	-
昨天散步回來忘記餵狗然後牠們一直叫	-
聽說先喝水再吃飯會瘦	-
明天早上要先運動然後去買菜	-
你吃完飯沒	-
我朋友喝完酒就去睡覺然後感冒了	-
好累喔然後今天好熱	-`;
test('blind set of 60 chains',()=>{
  const rows=BLIND.trim().split('\n').map(l=>l.split('\t'));
  assert.equal(rows.length,60);
  const right=rows.filter(([text,want])=>tokens(text)===want).length;
  assert.ok(right>=54,right+'/60');
});

test('the examples in the plan',()=>{
  assert.equal(tokens('帶兩隻狗去散步，回來擦腳再餵牠們'),'walk meal:B');
  assert.equal(tokens('先喝水再打太極'),'drink taichi');
  assert.equal(tokens('洗完碗去澆花然後看電視'),'wash balcony tv');
  assert.equal(tokens('先餵兩隻狗再自己吃飯'),'meal:B eat');
  assert.equal(tokens('幫瑪吉梳毛順便擦腳'),'groom:M wipe:M');
  assert.equal(tokens('幫瑪吉洗澡然後吹乾'),'bath:M dry:M');
});

test('chatter and one-command sentences are no chain',()=>{
  for(const text of ['昨天我帶狗散步回來很累','等一下要不要先喝水再說','醫生說喝完水再運動比較好','他們吃完飯就走了',
    '如果下雨就不要散步了然後在家看電視','你覺得先吃飯還是先洗澡','天氣很熱然後我就在想事情','喝水','瑪吉過來','再看一次'])
    assert.equal(read(text,readers),null,text);
});

test('cuts, the unclear step and the limit',()=>{
  assert.deepEqual(split('瑪吉，過來然後坐下'),['瑪吉過來','坐下']);
  const some=read('先喝水然後整理一下再看書',readers).steps;
  assert.equal(some.length,3);assert.ok(some[1].unclear&&some[1].options.length);
  assert.match(read('喝水然後看書然後洗碗然後澆花然後看電視然後聽音樂',readers).error,/最多五步/);
});

// A plan on a fake house: every step is a ticket the test finishes by hand.
function house(hour=14){
  const live=[],fpv={ownerScene:null,ownerActivity:null,held:false,stopped:0,holdLife(v){this.held=v;},stopOwner(){this.stopped++;this.ownerScene=this.ownerActivity=null;}};
  const ctx={fpv,allowed:()=>true,play:{game:{phase:null}},stage:{dataset:{}},care:{care:{active:false}},
    companion:{handle:step=>step.kind==='stop'?null:command('t-'+step.kind,step.label,t=>{live.push({step,t});},'t-'+step.kind+live.length)}};
  let at=Date.UTC(2026,11,24,hour-8);
  const plans=createPlans(ctx,{every:()=>1,stopEvery:()=>{},now:()=>at});
  const run=seconds=>{for(let i=0;i<seconds;i++){at+=1000;plans.tick();}};
  const say=text=>plans.go((read(text,readers)??resolve([text]).result).steps);
  const states=()=>plans.items.map(i=>i.state).join(' ');
  return {ctx,fpv,plans,run,say,live,states};
}

test('the next step waits for the one before; a scene lingers only when something follows',()=>{
  const h=house();
  h.say('看電視然後喝水');
  assert.equal(h.live.length,1);assert.ok(h.fpv.held);
  h.run(30);assert.equal(h.live.length,1,'not on a timer: the ticket is not done');
  h.fpv.ownerActivity={id:'tv'};h.live[0].t.done();
  h.run(LINGER-5);assert.equal(h.live.length,1);
  h.run(10);assert.equal(h.live.length,2);
  h.live[1].t.done();h.run(3);
  assert.equal(h.plans.active,false);assert.equal(h.fpv.held,false);assert.equal(h.states(),'done done');
});

test('a light or a camera command leaves the command under way alone',()=>{
  const h=house();let cancelled=0;
  const before=()=>cancelled++;
  for(const kind of ['dim','camera','curtain']){
    const handle=h.plans.go([{kind,label:kind}],before);
    assert.equal(cancelled,0,kind+' cancelled the command before it');
    assert.ok(handle.ticket,kind);
    handle();assert.equal(cancelled,1,'停 still ends the earlier one');cancelled=0;
  }
  h.plans.go([{kind:'read',label:'看書'}],before);
  assert.equal(cancelled,1,'a command for him replaces it');
});

test('a household scene is finished after one round of its script',()=>{
  const h=house();
  h.say('洗碗然後關燈');
  h.fpv.ownerScene='wash';h.live[0].t.done();h.run(1);
  h.fpv.ownerActivity={id:'wash',t:9};h.run(5);assert.equal(h.live.length,1);
  h.fpv.ownerActivity={id:'wash',t:14.2};h.run(2);assert.equal(h.live.length,2);
});

test('a meal that goes on to the washing-up is a finished meal',()=>{
  const h=house();
  h.say('先吃飯再看電視');
  h.fpv.ownerScene='eat';h.live[0].t.done();h.run(1);
  h.fpv.ownerActivity={id:'eat',t:39.8};h.run(1);
  h.fpv.ownerScene='wash';h.fpv.ownerActivity={id:'wash',t:.1};h.run(3);
  assert.equal(h.live.length,2,'television follows');
});
test('walk is one step up to the end of the care at the door',()=>{
  const h=house(),body=new Set();
  globalThis.document={body:{classList:{contains:c=>body.has(c)}},documentElement:{dataset:{home3dDrawn:'1'}}};
  try{
    h.say('帶兩隻狗去散步，回來擦腳再喝水');body.add('journey-active');
    assert.deepEqual(h.plans.items.map(i=>i.step.kind),['walk','drink'],'no second wipe');
    h.live[0].t.done();h.run(60);assert.equal(h.live.length,1,'still walking');
    body.clear();h.ctx.care.care.active=true;h.run(40);assert.equal(h.live.length,1,'still wiping');
    h.ctx.care.care.active=false;h.run(2);assert.equal(h.live.length,2);
  }finally{delete globalThis.document;}
});

test('the 散步完成 card does not stall a plan that goes on',()=>{
  const h=house();let taps=0,out=false;
  const done={hidden:false,offsetParent:null,querySelectorAll:()=>[{},{click:()=>taps++}]};
  globalThis.document={body:{classList:{contains:()=>out}},documentElement:{dataset:{home3dDrawn:'1'}},querySelector:()=>done};
  try{
    h.say('帶狗去散步回來喝水');out=true;h.live[0].t.done();h.run(3);assert.equal(taps,0);h.run(3);assert.equal(taps,1);
  }finally{delete globalThis.document;}
});

test('停 during the walk ends the walk as well',()=>{
  const h=house();let out=false,ended=0;
  globalThis.document={body:{classList:{contains:()=>out}},documentElement:{dataset:{home3dDrawn:'1'}},
    querySelector:s=>s.startsWith('.journey-transport')?{click(){ended++;out=false;}}:null};
  try{
    h.say('帶狗去散步回來喝水');out=true;h.live[0].t.done();h.run(2);h.say('停');
    assert.equal(ended,1);assert.equal(h.plans.active,false);
  }finally{delete globalThis.document;}
});

test('skip, cancel and a step that fails',()=>{
  const h=house();
  h.say('喝水然後看書然後洗碗');
  h.plans.actions.skip(h.plans.items[1]);
  h.live[0].t.fail('主人走不到那裡');h.run(1);
  assert.equal(h.states(),'skip skip now');
  assert.equal(h.plans.items[0].why,'主人走不到那裡');
  assert.equal(h.live.at(-1).step.kind,'wash');
  h.plans.actions.cancel();
  assert.equal(h.plans.active,false);assert.equal(h.live.at(-1).t.state,'cancel');assert.equal(h.fpv.held,false);
});

test('停 cancels all; lights run beside; a walk asks first; another thing goes in front',()=>{
  let h=house();
  h.say('喝水然後看書');h.say('停');
  assert.equal(h.plans.active,false);
  h=house();
  h.say('喝水然後看書');h.say('關燈');
  assert.equal(h.states(),'now wait');
  h.say('帶狗去散步');
  assert.equal(h.plans.ask.count,1);assert.equal(h.states(),'now wait');
  h.plans.actions.answer(false);
  assert.deepEqual(h.plans.items.map(i=>i.step.kind),['drink','read','walk']);
  h.say('洗碗');
  assert.deepEqual(h.plans.items.map(i=>i.step.kind),['wash','drink','read','walk']);
  assert.equal(h.live.at(-1).step.kind,'wash');
  h.say('帶狗去散步');h.plans.actions.answer(true);
  assert.equal(h.plans.active,false,'the walk alone replaced the plan');
});

test('somebody takes him away: the plan waits for 繼續',()=>{
  const h=house();
  h.say('喝水然後看書');
  h.live[0].t.cancel();h.run(5);
  assert.ok(h.plans.paused);assert.equal(h.live.length,1);
  h.plans.actions.resume();assert.equal(h.live.length,2);
});

test('a plan that only waits for an answer or 繼續 lets him live on, and go to bed at 22:00',()=>{
  let h=house();
  h.say('喝水然後看書');h.live[0].t.cancel();h.run(2);
  assert.ok(h.plans.paused);assert.equal(h.fpv.held,false,'paused');
  h.plans.actions.resume();h.run(1);assert.equal(h.fpv.held,true,'running again');
  h=house();
  h.plans.go([{unclear:true,label:'?',options:[]},{kind:'drink',label:'喝水'}]);h.run(2);
  assert.equal(h.fpv.held,false,'asking');
});

test('at night every step of a list asked for runs, the dog ones too (owner 12/25)',()=>{
  const h=house(23);
  h.say('喝水然後餵狗然後看書');
  h.live[0].t.done();h.run(3);
  assert.equal(h.states(),'done now wait');
  assert.equal(h.live.at(-1).step.kind,'meal');
});

function walkingHouse(){
  const h=house(),state={out:true,ended:0,back:0};
  const done={hidden:true,offsetParent:null,querySelectorAll:()=>[{},{click:()=>{state.back++;state.out=false;}}]};
  globalThis.document={body:{classList:{contains:()=>state.out}},documentElement:{dataset:{home3dDrawn:'1'}},
    querySelector:s=>s.startsWith('.journey-transport')?{click(){state.ended++;state.out=false;}}:done};
  return {h,state,done};
}

test('a chain said on a walk no plan started waits for it, and never skips',()=>{
  const {h,state,done}=walkingHouse();
  try{
    h.say('先喝水然後看電視');h.run(20);
    assert.equal(h.live.length,0);
    assert.deepEqual(h.plans.items.map(i=>i.state),['wait','wait']);
    done.hidden=false;h.run(8);assert.equal(state.back,1,'「散步完成」 does not stall it');
    h.run(2);assert.equal(h.live.length,1);assert.equal(h.plans.items[0].state,'now');
  }finally{delete globalThis.document;}
});

test('現在結束散步 ends it, and the list starts',()=>{
  const {h,state}=walkingHouse();
  try{
    h.say('先喝水然後看電視');h.plans.actions.endWalk();h.run(2);
    assert.equal(state.ended,1);assert.equal(h.live.length,1);
  }finally{delete globalThis.document;}
});

test('a walk in a chain said on a walk is that walk',()=>{
  const {h,state}=walkingHouse();
  try{
    h.say('帶狗去散步回來喝水');h.run(20);
    assert.equal(h.live.length,0,'no second walk');assert.equal(h.plans.items[0].state,'now');
    state.out=false;h.run(20);assert.equal(h.live.length,1);assert.equal(h.plans.items[1].state,'now');
  }finally{delete globalThis.document;}
});

test('general cuts: one breath, the verb said twice, a call and then more, his own meal',()=>{
  for(const [text,want] of [
    ['換睡衣刷牙睡覺','outfit brush sleep'],['打電腦打完喝水','desk drink'],
    ['丟球，然後叫牠們回來坐下','fetch:B call:B sit:B'],['兩隻狗過來集合坐下','call:B sit:B'],
    ['開冰箱拿牛奶再看平板','fridge pad'],['我要煮飯，煮完吃飯','cook eat'],['先吃飯再餵狗','eat meal:B'],
    ['吃飯','eat'],['瑪吉吃飯','meal:M'],['餵飯','meal:B']])
    assert.equal(tokens(text),want,text);
});

test('talk about somebody or something starts nothing',()=>{
  for(const text of ['他每天都先喝水再看電視','那個公園可以遛狗','刷卡可以嗎','你幫我看一下這封信'])
    assert.equal(tokens(text),'-',text);
});

test('after a plan at night he goes back to bed: nothing wakes him for milk',async()=>{
  const {storyAt}=await import('./owner_life.js');
  for(const [h,m] of [[22,0],[23,0],[2,0],[5,29]])
    assert.equal(storyAt(Date.UTC(2026,11,24,h-8,m))[1],'sleep',h+':'+m);
});

// Independent review, 12/24.
function bench(){
  let now=Date.parse('2026-12-24T03:00:00Z'),tickf,list=[];
  const calls=[],stage={dataset:{}};
  const fpv={active:true,ownerScene:null,ownerActivity:null,playOwner:{x:0,y:0},holdLife(){},
    stopOwner(){this.ownerScene=this.ownerActivity=null;},
    startScene(id){calls.push(id);this.ownerScene=id;this.ownerActivity={id,t:id==='wash'?99:5};return {state:'done'};}};
  const ctx={fpv,stage,allowed:()=>true,brain:()=>null,play:{game:{}}};
  const plans=createPlans(ctx,{card:p=>list=p.items,every:f=>{tickf=f;return 1;},stopEvery(){},now:()=>now});
  const run=seconds=>{for(let i=0;i<seconds*5;i++){now+=200;tickf();}};
  return {plans,calls,stage,fpv,run,states:()=>list.map(i=>i.step.kind+':'+i.state)};
}
const S=kind=>({kind,label:kind});

test('暫停 stops the plan clock: nothing is skipped or ended while the home is paused',()=>{
  const b=bench();b.plans.go([S('read'),S('cook')]);b.run(2);
  b.stage.dataset.homePaused='';b.run(400);
  assert.deepEqual(b.calls,['read']);
  assert.deepEqual(b.states(),['read:now','cook:wait']);
  delete b.stage.dataset.homePaused;b.run(200);
  assert.deepEqual(b.calls,['read','cook']);
  b.plans.cancel();
});
test('the workout pause stops it too',()=>{
  const b=bench();b.plans.go([S('read'),S('cook')]);b.run(2);
  b.stage.dataset.fpvWorkout='1';b.stage.querySelector=()=>({getAttribute:()=>'true'});b.run(400);
  assert.deepEqual(b.calls,['read']);
  b.plans.cancel();
});
test('a button tapped during a plan gets the ticket of its own step, not of the list',()=>{
  const b=bench();b.plans.go([S('read'),S('cook'),S('eat')]);b.run(2);
  const h=b.plans.go([S('wash')]);
  assert.equal(h.ticket.state,'running');
  h.ticket.cancel();   // the second tap
  assert.equal(b.plans.active,true);
  assert.equal(h.ticket.state,'cancel');
  b.run(2);
  assert.deepEqual(b.states(),['read:done','wash:skip','cook:now','eat:wait']);
  b.plans.cancel();
});
test('a step still waiting for 取消或保留 has its own ticket as well',()=>{
  const b=bench();b.plans.go([S('read'),S('cook')]);b.run(2);
  const h=b.plans.go([S('sleep')]);
  assert.equal(h.ticket.state,'running');h.ticket.cancel();
  assert.equal(b.plans.ask,null);assert.equal(b.plans.active,true);
  b.plans.cancel();
});
test('a paused plan stays paused after a step put in front of it',()=>{
  const b=bench();b.plans.later([S('cook')]);
  b.plans.go([S('wash')]);b.run(300);
  assert.deepEqual(b.calls,['wash']);
  assert.equal(b.plans.paused,true);
  assert.deepEqual(b.states(),['wash:done','cook:wait']);
  b.plans.actions.resume();b.run(2);
  assert.deepEqual(b.calls,['wash','cook']);
  b.plans.cancel();
});
test('停止 ends a walk no plan started, even where other commands are refused',async()=>{
  const {dispatch}=await import('./nl_actions.js');
  let ended=0;const before=globalThis.document;
  globalThis.document={body:{classList:{contains:c=>c==='journey-active'}},
    querySelector:s=>s==='.journey-transport button:last-child'?{click(){ended++;}}:null};
  try{
    const ticket=dispatch({kind:'stop',label:'停止'},{fpv:{stopOwner(){}},allowed:()=>false});
    assert.equal(ticket.state,'done',ticket.detail);assert.equal(ended,1);
  }finally{globalThis.document=before;}
});

test('a list waits out the welcome at the door, and marks itself so no other welcome breaks in',()=>{
  const h=house(),body=new Set();
  globalThis.document={body:{classList:{contains:c=>body.has(c)}},documentElement:{dataset:{home3dDrawn:'1'}},querySelector:()=>null};
  try{
    h.say('喝水然後看書');
    assert.equal(h.ctx.stage.dataset.homeList,'1');
    body.add('journey-active');h.live[0].t.done();h.fpv.ownerScene=null;h.run(30);
    // The walk ends: first nothing has started yet (coming), then the welcome and care (active).
    body.delete('journey-active');h.ctx.care.care.coming=true;h.run(20);
    const before=h.live.length;
    h.ctx.care.care.coming=false;h.ctx.care.care.active=true;h.run(20);
    assert.equal(h.live.length,before,'nothing starts over the welcome');
    h.ctx.care.care.active=false;h.run(3);
    assert.equal(h.live.length,before+1);
    h.plans.actions.cancel();
    assert.equal(h.ctx.stage.dataset.homeList,undefined);
  }finally{delete globalThis.document;}
});

test('an order says whether it needs him or the dogs',()=>{
  const h=house(),heard=[],was=globalThis.dispatchEvent;
  globalThis.dispatchEvent=e=>{if(e.type==='home3d:order')heard.push(e.moves);return true;};
  try{h.say('開燈');h.say('喝水');assert.deepEqual(heard,[false,true]);}finally{globalThis.dispatchEvent=was;}
});

test('every dish is eaten at the table: the meal is not ticked before he has had it',()=>{
  for(const [said,dish] of [['吃早餐然後看電視','breakfast'],['吃麵然後看書','noodles'],['吃水果然後看電視','fruit']]){
    const h=house();
    h.say(said);assert.equal(h.plans.items[0].step.kind,dish);
    h.fpv.ownerScene='eat';h.live[0].t.done();h.run(5);
    h.fpv.ownerActivity={id:'eat',t:9};h.run(5);assert.equal(h.live.length,1,said+': still eating');
    h.fpv.ownerActivity={id:'eat',t:40.2};h.run(2);assert.equal(h.live.length,2,said);
    assert.equal(h.states(),'done now',said);
  }
});

test('「停止抱瑪吉」 during 「抱瑪吉睡覺」: she is not picked up again, and no lap follows',()=>{
  const h=house();
  h.say('抱瑪吉睡覺');
  assert.equal(h.live.length,1);
  h.say('停止抱瑪吉');
  h.live.at(-1).t.done();h.run(5);
  assert.equal(h.live.length,2,'the pickup and the 放下, nothing else');
  assert.equal(h.plans.active,false);
  for(const t of ['停止再抱','停止再抱瑪吉','不要再抱瑪吉'])assert.equal(read(t,readers),null,t);
});
