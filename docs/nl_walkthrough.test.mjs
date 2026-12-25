// iPad walkthrough fixes (12/22).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {dispatch,dogCome,fetchAfterWalk} from './nl_actions.js';
import {understand} from './companion.js';
import {createBus,plain} from './command_feedback.js';

function fakeBrain(){
  const agents=['狗-1','狗-2'].map(id=>({id,token:null,goal:null,playArrived:false}));
  const at=id=>agents.find(a=>a.id===id);
  return {poses:agents,guiding:false,
    playMove(id,goal,speed,token){Object.assign(at(id),{goal,token,playArrived:false});return true;},
    playTrick(id){return at(id).token={};},
    playEnd(token){for(const a of agents)if(a.token===token)a.token=null;},
    ownsMove:token=>agents.some(a=>a.token===token)};
}

test('come works from the dining room: both dogs walk up to the owner and sit',async()=>{
  const b=fakeBrain(),owner={x:700,y:500,yaw:0};
  const ticket=createBus()('come','兩隻狗 → 叫過來',t=>dogCome({kind:'call',dog:2},{brain:()=>b,fpv:{playOwner:owner}},t));
  assert.equal(ticket.state,'running');
  for(const d of b.poses){
    assert.ok(Math.hypot(d.goal.x-owner.x,d.goal.y-owner.y)<70,'goal is next to the owner');
    assert.ok(d.goal.y<owner.y,'goal is in front of him');
    d.playArrived=true;
  }
  assert.ok(Math.hypot(b.poses[0].goal.x-b.poses[1].goal.x,b.poses[0].goal.y-b.poses[1].goal.y)>=40,'dogs do not share a spot');
  await wait(350);
  assert.equal(ticket.state,'done');
});

test('only a call from outside the living room skips the toy game',()=>{
  const used=[];
  const ctx=point=>({allowed:()=>true,fpv:{active:true,playOwner:point},brain:()=>fakeBrain(),
    play:{runCommand:kind=>used.push(kind)}});
  dispatch({kind:'call',dog:0,label:'a'},ctx({x:800,y:300,yaw:0}));
  assert.deepEqual(used,['call']);
  const away=dispatch({kind:'call',dog:0,label:'b'},ctx({x:700,y:500,yaw:0}));
  assert.deepEqual(used,['call']);
  assert.equal(away.state,'running');
  away.cancel();
});

test('a run command closes the panel, except the exercise idea',()=>{
  const source=readFileSync(new URL('./nl_command.js',import.meta.url),'utf8');
  assert.match(source,/if\(!steps\.some\(s=>s\.kind==='idea'\)\)show\(false\);/);
});

test('the walk-route sheet is above the stage dock and command banner',()=>{
  const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
  const sheet=+read('./index.html').match(/\.hikePanel \{[^}]*z-index:(\d+)/)[1];
  const banner=+read('./command_feedback.css').match(/\.command-stack\{[^}]*z-index:(\d+)/)[1];
  assert.ok(sheet>banner);
});

test('the sofa request takes the dogs from the feeding scene at the default start',async()=>{
  const {makeDogBrain}=await import('./dog_brain.js');
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture),owner={x:584,y:472,yaw:-1.54},act={id:'feed',t:3,...owner};
  b.setLivingRoom({hour:13,tv:false,life:true,needs:{},dogLife:true,dogPair:true,ownerActivity:act,owner,
    points:m.rooms.find(r=>r.name.startsWith('客廳')).points});
  const step=seconds=>{for(let i=0;i<seconds*20;i++){act.t+=.05;b.update(.05);}};
  step(20);
  assert.ok(b.isPlaying('狗-1')&&!b.isHeld('狗-1'),'held by the household scene only');
  const first=b.requestSofa('狗-1');assert.ok(first);
  for(let i=0;i<60&&first.state!=='done';i++){step(1);b.setChaseTarget('狗-1',owner);assert.notEqual(first.state,'fail');}
  assert.equal(first.state,'done');
  const second=b.requestSofa('狗-2');assert.ok(second);
  for(let i=0;i<60&&second.state!=='done';i++)step(1);
  assert.equal(second.state,'done');
});

test('household scenes have spoken commands',()=>{
  const got=t=>understand(t).steps?.map(s=>s.kind).join();
  for(const [text,kind] of [['泡咖啡','brew'],['手沖咖啡','brew'],['去泡咖啡','brew'],['洗碗','wash'],['澆花','balcony'],['餵狗','meal'],['準備狗食','meal']])
    assert.equal(got(text),kind,text);
});

test('his other daily scenes have spoken commands, and 「吃飯」 alone is his own meal',()=>{
  const got=t=>understand(t).steps?.map(s=>s.kind).join();
  for(const [text,kind] of [['睡覺','sleep'],['主人去睡覺','sleep'],['用電腦','desk'],['煮飯','cook'],['去做菜','cook'],['主人吃飯','eat'],
    ['主人去吃飯','eat'],['吃晚餐','eat'],['刷牙','brush'],['伸展','stretch'],['吃飯','eat'],['瑪吉吃飯','meal'],['兩隻狗吃飯','meal'],['開飯','meal'],['餵飯','meal'],['瑪吉坐下','sit'],['瑪吉過來','call']])
    assert.equal(got(text),kind,text);
  assert.ok(understand('瑪吉刷牙').error);
});

test('banner text has no icons or key letters, and only a finished one expires',()=>{
  assert.equal(plain('主人 → 👤 第一人稱　V'),'主人 → 第一人稱');
  assert.equal(plain('鏡頭 → 鳥瞰　O / Overview O'),'鏡頭 → 鳥瞰 / Overview');
  assert.equal(plain('第 1 步 · 臥室1'),'第 1 步 · 臥室1');
  assert.match(readFileSync(new URL('./command_feedback.js',import.meta.url),'utf8'),/if\(state==='done'&&!expiry\)expiry=setTimeout\(remove,5000\);/);
});

test('丟球 from the dining room walks him to the living room first',async()=>{
  let at={x:600,y:470,yaw:0};const used=[];
  const ticket=createBus()('fetch','丟球',t=>fetchAfterWalk({kind:'fetch',dog:2},{fpv:{walkOwner:()=>()=>{},get playOwner(){return at;}},play:{runCommand:k=>used.push(k)}},t));
  await wait(300);assert.deepEqual(used,[]);
  at={x:840,y:340,yaw:0};await wait(300);
  assert.deepEqual(used,['fetch']);assert.equal(ticket.state,'done');
});

test('cancelling 丟球 while he is walking stops the walk and throws nothing',async()=>{
  let halted=0;const used=[];
  const ticket=createBus()('fetch','丟球',t=>fetchAfterWalk({kind:'fetch',dog:2},{fpv:{walkOwner:()=>()=>halted++,playOwner:{x:600,y:470,yaw:0}},play:{runCommand:k=>used.push(k)}},t));
  ticket.cancel();await wait(300);
  assert.equal(halted,1);assert.deepEqual(used,[]);assert.equal(ticket.state,'cancel');
});

test('the stacked-banner button says what it does in words',()=>{
  const source=readFileSync(new URL('./indoor_ui.js',import.meta.url),'utf8');
  assert.match(source,/'看下一則（共 '\+rows\.length\+' 則）'/);
  assert.doesNotMatch(source,/↻/);
});

test('a busy owner can still call the dogs and throw: no 不在場 while they are there',async()=>{
  const moved=[],walked=[];
  const fpv={active:true,playOwner:{x:840,y:180,yaw:0},ownerActivity:{id:'tv'},walkOwner:()=>(walked.push(1),()=>{}),playBlocked:false};
  const brain={playMove:(id,goal,speed,token)=>moved.push(id),ownsMove:()=>true,poses:[{id:'狗-1'}],playEnd(){}};
  const ctx={fpv,play:{runCommand:()=>assert.fail('the toy play is off while he is busy'),game:{}},brain:()=>brain,allowed:()=>true};
  const call=dispatch({kind:'call',dog:0,label:'瑪吉過來'},ctx);
  assert.deepEqual(moved,['狗-1']);call.ticket?.cancel?.();call.cancel?.();
  const fetch=dispatch({kind:'fetch',dog:2,label:'丟球'},ctx);
  assert.equal(walked.length,1,'he gets up first');fetch.cancel?.();
});

test('暫停 and a page put away do not count against the time he has to reach the rug',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const stage={dataset:{}};
  const ticket=createBus()('fetch','丟球',x=>fetchAfterWalk({kind:'fetch',dog:2},
    {stage,fpv:{walkOwner:()=>()=>{},playOwner:{x:600,y:470,yaw:0}},play:{runCommand(){}}},x));
  const pass=(seconds,step=200)=>{for(let ms=0;ms<seconds*1000;ms+=step)t.mock.timers.tick(step);};
  pass(10);stage.dataset.homePaused='';pass(120);
  assert.equal(ticket.state,'running','paused');
  delete stage.dataset.homePaused;pass(10);
  globalThis.document={hidden:true};pass(120);assert.equal(ticket.state,'running','page away');
  delete globalThis.document;pass(9);assert.equal(ticket.state,'running');
  pass(3);assert.equal(ticket.state,'fail',ticket.detail);
});

test('過來: 暫停 does not use up the time a dog has to reach him',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const stage={dataset:{}};
  const brain={playMove:()=>true,ownsMove:()=>true,poses:[{id:'狗-1'}],playEnd(){}};
  const ticket=createBus()('come','瑪吉過來',x=>dogCome({kind:'call',dog:0},
    {stage,brain:()=>brain,fpv:{playOwner:{x:840,y:180,yaw:0}}},x));
  const pass=seconds=>{for(let ms=0;ms<seconds*1000;ms+=100)t.mock.timers.tick(100);};
  pass(10);stage.dataset.homePaused='';pass(120);
  assert.equal(ticket.state,'running','paused: '+ticket.detail);
  delete stage.dataset.homePaused;pass(15);assert.equal(ticket.state,'running',ticket.detail);
  pass(7);assert.equal(ticket.state,'fail',ticket.detail);
});

test('every word for carrying a dog and for the window reaches the household',()=>{
  const asked=[];
  const ctx={allowed:()=>true,fpv:{active:true},play:{runCommand:()=>null},care:{command:(kind,dog)=>{asked.push(kind+dog);return {state:'running'};}}};
  for(const [text,want] of [['抱瑪吉','hold0'],['抱起莎拉','hold1'],['放下','putdown'],['抱著坐沙發','lap'],['一起看窗外','together']]){
    const steps=understand(text).steps??understand(text);
    asked.length=0;
    assert.ok(dispatch(steps[0],ctx),text+' does nothing');
    assert.ok(asked[0]?.startsWith(want),text+' -> '+asked[0]);
  }
});

test('停止 puts a held dog down',()=>{
  let down=0;
  const ctx={allowed:()=>true,fpv:{active:true,stopOwner(){}},play:{},care:{holding:true,carry:{down(){down++;}}}};
  dispatch({kind:'stop',label:'停止'},ctx);
  assert.equal(down,1);
});
