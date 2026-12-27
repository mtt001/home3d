import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse,suggest} from './nl_grammar.js';
import {sequence,dogTrip} from './nl_actions.js';
import {makeDogBrain} from './dog_brain.js';
import {createBus} from './command_feedback.js';

const cases={
  tv:'主人去看電視|看電視|請看電視|看TV|watch TV|watch television|please watch the TV|owner watch tv',
  workout:'開始健身|主人運動|開始運動|健身|workout|work out|start workout|start a workout|start exercising|exercise',
  rest:'停止健身|停止運動|stop workout|stop exercising',
  on:'開燈|打開燈|開啟室內燈|lights on|light on|switch on the lights|turn the light on',
  off:'關燈|關掉燈|關閉室內燈|lights off|turn off the lights|switch the light off|LIGHT OFF!',
  fetch:'丟球|玩球|瑪吉撿球|莎拉扔球|fetch|play fetch|throw the ball|throw a ball',
  call:'瑪吉過來|莎拉來這裡|叫過來|Maggie come here|call Sara|call both dogs',
  meal:'開飯|兩隻狗吃飯|餵瑪吉|莎拉吃飯|feed the dogs|feed Sarah|dinner',
  pet:'摸摸瑪吉|莎拉摸摸頭|pet Maggie|pet both dogs',
  room:'帶瑪吉去廚房|莎拉去臥室|馬吉去廚坊|兩隻狗去客廳|瑪吉去走道|帶莎拉去浴室|瑪吉去和室|莎拉去陽台|walk the dogs to the bedroom|Maggie to the kitchen|take Sara to the lounge|walk both dogs to the dining room|Magie to the kichen|Sarah to the bedrom|bring Maggie to the bathroom',
  sofa:'莎拉上沙發|瑪吉跳上沙發|沙拉上沙發|兩隻上沙發|Maggie jump on the sofa|Sara on the couch|Sarah hop onto the sofa|dogs get on the couch',
  time:'晚上八點|下午三點半|上午十一點|早上七點|２０：００|8 pm|8:30 am|set time to 17:00|12am|12pm'
};
for(const [kind,phrases] of Object.entries(cases))for(const s of phrases.split('|')){
  test(s,()=>assert.equal(parse(s).steps?.[0].kind,kind));
}
test('clarification and inherited subjects',()=>{
  for(const s of ['狗狗去廚房','walk the dog to the bedroom','上沙發','先去廚房再上沙發'])assert.ok(parse(s).ask);
  assert.deepEqual(parse('先去廚房再上沙發',1).steps.map(s=>s.dog),[1,1]);
  assert.deepEqual(parse('Maggie to the kitchen then jump on the sofa then lights off').steps.map(s=>s.dog),[0,0,undefined]);
  assert.equal(parse('walk the dogs to the bedroom').steps[0].dog,2);
  assert.equal(parse('晚上八點').steps[0].minute,1200);
  assert.equal(parse('12am').steps[0].minute,0);
  assert.ok(suggest('帶瑪').includes('帶瑪吉去廚房'));
  assert.ok(suggest('lig').includes('lights off'));
});
test('reject unsafe partial, negated or malformed input',()=>{
  for(const s of ['','不要丟球','do not turn lights off','lights off then','丟球再拆掉房子','24:00','13pm','8:60','Maggie or Sara jump on sofa','<script>'])assert.ok(!parse(s).steps,s);
});
test('sequences gate on completion and stop on failure or cancel',()=>{
  for(const end of ['done','fail','cancel']){
    let ticket;const queue=[],seen=[];
    const stop=sequence([1,2],s=>{seen.push(s);return ticket=createBus()(s,'',()=>{});},fn=>queue.push(fn));
    queue.shift()();assert.deepEqual(seen,[1]);
    if(end==='cancel')stop();else ticket[end]();
    queue.shift()();assert.equal(seen.length,end==='done'?2:1);
  }
});
for(const phrase of ['帶瑪吉去廚房','walk the dogs to the bedroom','莎拉上沙發','先去廚房再上沙發','兩隻狗上沙發']){
  test('real model '+phrase,t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const b=makeDogBrain(model,model.furniture);
    b.setLivingRoom({hour:10});b.exploreLounge();
    for(const step of parse(phrase,1).steps){
      const ticket=createBus()('test',phrase,x=>dogTrip(step,{brain:()=>b,rooms:model.rooms},x));
      for(let i=0;i<600&&ticket.state==='running';i++){b.update(.1);t.mock.timers.tick(100);}
      assert.equal(ticket.state,'done',ticket.detail);
      if(step.kind==='sofa')assert.equal(b.poses[1].sofa,'sleep');
      if(step.dog===2)assert.ok(Math.hypot(b.poses[0].x-b.poses[1].x,b.poses[0].y-b.poses[1].y)>40);
    }
  });
}
test('parent cancellation between two immediate actions prevents the second',()=>{
  const queue=[],seen=[],send=createBus();
  const parent=send('chain','chain',p=>{
    p.stop=sequence([1,2],s=>{seen.push(s);return send(s,'',t=>t.done());},fn=>queue.push(fn),p);
  });
  parent.cancel();queue.shift()();
  assert.deepEqual(seen,[1]);assert.equal(parent.state,'cancel');
});
test('hidden dog is rejected before navigation',()=>{
  const step=parse('莎拉去臥室').steps[0];
  const ticket=createBus()('test','',t=>dogTrip(step,{brain:()=>({}),visible:()=>false},t));
  assert.equal(ticket.state,'fail');assert.match(ticket.detail,/不在場/);
});

test('a command before the first picture waits, runs once ready, and only the newest counts',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const {runPlan,WAITING}=await import('./nl_actions.js');
  const data={};globalThis.document={documentElement:{dataset:data}};
  t.after(()=>{delete globalThis.document;});
  const ran=[];
  const ctx={allowed:()=>true,fpv:{},play:{},solar:s=>ran.push(s.kind+s.minute)};
  const first=runPlan(parse('早上七點').steps,ctx).ticket;
  const second=runPlan(parse('晚上八點').steps,ctx).ticket;
  assert.equal(first.state,'cancel');
  assert.equal(second.detail,WAITING);
  t.mock.timers.tick(3000);
  assert.deepEqual(ran,[]);assert.equal(second.state,'running');
  data.home3dDrawn='true';
  for(let i=0;i<20;i++)t.mock.timers.tick(100);
  assert.deepEqual(ran,['time1200']);assert.equal(second.state,'done');
});
test('a slow first picture never loses the command: it says it is waiting and runs when the picture is there',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const {runPlan}=await import('./nl_actions.js');
  const data={};globalThis.document={documentElement:{dataset:data},querySelector:()=>null};
  t.after(()=>{delete globalThis.document;});
  const ran=[],ctx={allowed:()=>true,fpv:{},play:{},solar:s=>ran.push(s.minute)};
  const cancelled=runPlan(parse('早上七點').steps,ctx);
  cancelled();assert.equal(cancelled.ticket.state,'cancel');
  const late=runPlan(parse('晚上八點').steps,ctx).ticket;
  for(let i=0;i<900;i++)t.mock.timers.tick(100);
  assert.equal(late.state,'running');assert.match(late.detail,/還在準備.*好了就執行/);
  data.home3dDrawn='true';for(let i=0;i<20;i++)t.mock.timers.tick(100);
  assert.deepEqual(ran,[1200]);assert.equal(late.state,'done');
});
test('a page that failed to load, or a part that never arrives, still ends the wait',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const {runPlan}=await import('./nl_actions.js');
  const data={};let failed=null;
  globalThis.document={documentElement:{dataset:data},querySelector:()=>failed};
  t.after(()=>{delete globalThis.document;});
  const ctx={allowed:()=>true,fpv:{},play:{},solar(){}};
  const broken=runPlan(parse('晚上八點').steps,ctx).ticket;
  failed={};for(let i=0;i<5;i++)t.mock.timers.tick(100);
  assert.equal(broken.state,'fail');assert.match(broken.detail,/載入失敗/);
  failed=null;data.home3dDrawn='true';
  const stuck=runPlan(parse('晚上八點').steps,{...ctx,loading:()=>true}).ticket;
  for(let i=0;i<210;i++)t.mock.timers.tick(100);
  assert.equal(stuck.state,'fail');assert.match(stuck.detail,/還沒準備好/);
});
test('a refusal after loading still fails at once',async()=>{
  const {runPlan}=await import('./nl_actions.js');
  const {ticket}=runPlan(parse('瑪吉去廚房').steps,{allowed:()=>true,fpv:{},play:{},brain:()=>null,rooms:[]});
  assert.equal(ticket.state,'fail');assert.match(ticket.detail,/不在場/);
});

test('「瑪吉去陽台」 works in the real home, also while a 坐下 or 過來 is still holding the dog',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const {dogTrick}=await import('./nl_actions.js');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const balcony=model.rooms.find(r=>r.name==='後陽台').points;
  const xs=balcony.map(p=>p[0]),ys=balcony.map(p=>p[1]);
  for(const [phrase,dogs] of [['瑪吉去陽台',[0]],['莎拉去陽台',[1]],['兩隻狗去陽台',[0,1]]]){
    const b=makeDogBrain(model,model.furniture);b.setLivingRoom({hour:10});
    const ctx={brain:()=>b,rooms:model.rooms},step=parse(phrase).steps[0];
    const go=start=>{
      const ticket=createBus()('k',phrase,start);
      for(let i=0;i<700&&ticket.state==='running';i++){b.update(.1);t.mock.timers.tick(100);}
      assert.equal(ticket.state,'done',ticket.detail);
    };
    go(x=>dogTrick({kind:'sit',dog:2,label:'坐下'},ctx,x));
    assert.ok(b.isPlaying('狗-1'));
    go(x=>dogTrip(step,ctx,x));
    for(const i of dogs){
      const p=b.poses[i];
      assert.ok(p.x>=Math.min(...xs)&&p.x<=Math.max(...xs)&&p.y>=Math.min(...ys)&&p.y<=Math.max(...ys),p.x+','+p.y);
    }
  }
});

test('a dog sent to a room stays there for a while, and a new command takes it at once',async t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(model,model.furniture);
  const owner={x:220,y:640,yaw:0};
  b.setLivingRoom({hour:10,life:true,dogLife:true,needs:{},owner,ownerActivity:{id:'cook',...owner}});
  const run=ticketStep=>{
    const ticket=createBus()('k',ticketStep,x=>dogTrip(parse(ticketStep).steps[0],{brain:()=>b,rooms:model.rooms},x));
    for(let i=0;i<700&&ticket.state==='running';i++){b.update(.1);t.mock.timers.tick(100);}
    assert.equal(ticket.state,'done',ticket.detail);
  };
  run('瑪吉去陽台');
  for(let i=0;i<100;i++){b.update(.1);t.mock.timers.tick(100);}
  assert.ok(b.poses[0].x<55,'ran back after '+b.poses[0].x);
  assert.equal(b.guiding,false);
  run('瑪吉去客廳');
  for(let i=0;i<170;i++){b.update(.1);t.mock.timers.tick(100);}
  assert.equal(b.isPlaying('狗-1'),false);
});

// Seen on the live site 12/27: 「莎拉上沙發」 was refused while the page's opening ball game ran.
test('a sofa or room command ends a ball game first instead of being refused',()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  for(const step of [{kind:'sofa',dog:1},{kind:'room',dog:1,room:model.rooms[0].name}]){
    const game={phase:'throw',stop(){this.phase='';}},asked=[];
    const b={guiding:false,poses:[{id:'狗-1',x:0,y:0},{id:'狗-2',x:0,y:0}],isPlaying:()=>false,
      requestSofa:id=>(asked.push(id),{state:'running',cancel(){}}),
      tripGoal:()=>({x:0,y:0}),playMove:id=>(asked.push(id),true),ownsMove:()=>true,playEnd(){}};
    let ended=0;
    const ticket=createBus()('test','',t=>dogTrip(step,{fpv:{dropOwnPlay(){ended++;}},play:{game,giveWay(){ended++;}},rooms:model.rooms,brain:()=>game.phase?null:b},t));
    assert.equal(game.phase,'');assert.equal(ended,2);assert.equal(ticket.state,'running',ticket.reason);assert.deepEqual(asked,['狗-2']);
    ticket.stop?.();
  }
});
