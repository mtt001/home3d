// iPad walkthrough fixes (12/22).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {dispatch,dogCome} from './nl_actions.js';
import {createBus} from './command_feedback.js';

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
