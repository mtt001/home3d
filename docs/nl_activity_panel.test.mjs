import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activities} from './activity_panel.js';
import {dogPet,dispatch} from './nl_actions.js';
import {parse,scenes} from './nl_grammar.js';
import {understand} from './companion.js';

const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('every activity button sends words the typed command already understands',()=>{
  for(const a of activities){
    assert.ok(a.zh&&a.en&&a.icon,a.key);
    if(a.key==='crouch')continue;   // no spoken command; it presses the HUD's own 蹲下
    for(const text of [a.text,a.off].filter(Boolean)){
      assert.ok(parse(text).steps,text+' '+parse(text).error);
      assert.ok(understand(text).steps,text);
    }
    for(const scene of a.scenes||[])assert.ok([...scenes,'tv','brew','juice','coffee','balcony','feed','bowls'].includes(scene),scene);
  }
  assert.equal(parse('找球球').steps[0].dog,2,'both dogs unless one is named');
  assert.ok(!JSON.stringify(activities).includes('麻吉'));
});
test('the panel reuses the command path and does not acknowledge a tap twice',()=>{
  assert.match(source('nl_command.js'),/installActivities\(ctx,dock,text=>\{[\s\S]*?plans\.go\(steps,cancel\)/);
  assert.match(source('activity_plan.js'),/previous\?\.\(\);\n\s*return chain\?begin\(steps\):runPlan\(steps,ctx\)/,'one command still goes the usual way');
  assert.ok(source('command_feedback.js').includes('[data-act]'));
  assert.ok(source('owner_life.js').includes('.activities [data-act]'),'a tap must not cancel the scene before it is read');
  assert.ok(source('index.html').includes('href="./activity_panel.js"'));
});

test('摸摸 indoors: he frees his hands, calls her, and pets her once she is in reach',async()=>{
  const log=[],pose={id:'狗-1',x:0,y:0,playArrived:true};let busy=true;
  const brain={poses:[pose],playMove:(id,goal,speed,token)=>{log.push('come');return true;},playPoint:p=>p,ownsMove:()=>true,playEnd(){},playTrick:()=>({done:true})};
  const fpv={playOwner:{x:0,y:0,yaw:0},get ownerActivity(){return busy?{id:'read'}:null;},playBlocked:false,walkOwner(){log.push('free');busy=false;return ()=>{};}};
  const play={game:{},canTouch:()=>log.includes('come'),runCommand:(a,id)=>{log.push(a+id);return {state:'done'};}};
  const ticket={state:'running',progress(){},fail(r){this.state='fail';this.why=r;},done(){this.state='done';}};
  dogPet({kind:'pet',dog:0,label:'摸摸頭'},{brain:()=>brain,fpv,play},ticket);
  for(let i=0;i<40&&ticket.state==='running';i++)await new Promise(r=>setTimeout(r,50));
  assert.equal(ticket.state,'done',ticket.why);
  assert.deepEqual(log,['free','come','touch狗-1']);
});

test('摸摸 never breaks into feeding or a walk',()=>{
  for(const [fpv,game] of [[{ownerActivity:{id:'feed'}},{}],[{},{phase:'meal'}],[{leashed:true},{}]]){
    const touched=[],ticket={state:'running',progress(){},fail(r){this.state='fail';this.why=r;},done(){this.state='done';}};
    dogPet({kind:'pet',dog:0},{brain:()=>({}),fpv:{playOwner:{x:0,y:0,yaw:0},walkOwner:()=>touched.push('walk'),...fpv},
      play:{game,canTouch:()=>true,runCommand:()=>touched.push('pet')}},ticket);
    assert.equal(ticket.state,'fail');assert.match(ticket.why,/吃完|回家後/);assert.deepEqual(touched,[]);
  }
});

test('摸摸 calls her by name, and what he was doing goes on afterwards',async()=>{
  for(const [was,want] of [['pad','scene pad'],['tv','owner tv'],[undefined,undefined]]){
    const log=[],said=[];let busy=!!was;
    const fpv={playOwner:{x:0,y:0,yaw:0},get ownerActivity(){return busy?{id:was}:null;},playBlocked:false,
      walkOwner(){busy=false;return ()=>{};},startScene:id=>log.push('scene '+id),runOwnerCommand:id=>log.push('owner '+id)};
    const brain={poses:[{id:'狗-2',x:0,y:0,playArrived:true}],playMove:()=>({}),playPoint:p=>p,ownsMove:()=>true,playEnd(){},playTrick:()=>({done:true})};
    let near=!was;
    const play={game:{},attend:id=>log.push('call '+id),canTouch:()=>near||(near=true,!was),runCommand:()=>({state:'done'})};
    const ticket={state:'running',progress:t=>said.push(t),fail(r){this.state='fail';this.why=r;},done(){this.state='done';}};
    dogPet({kind:'pet',dog:1},{brain:()=>brain,fpv,play},ticket);
    for(let i=0;i<60&&ticket.state==='running';i++)await new Promise(r=>setTimeout(r,100));
    assert.equal(ticket.state,'done',ticket.why);
    assert.deepEqual(log.filter(x=>!x.startsWith('call')),want?[want]:[]);
    if(was){assert.ok(log.includes('call 狗-2'));assert.ok(said.includes('「莎拉，過來！」'));}
  }
});

test('摸摸 where he has no room to kneel: he walks to the living room and tries again there',async()=>{
  let at={x:784,y:176,yaw:0},tries=0;const log=[];
  const fpv={get playOwner(){return at;},ownerActivity:null,playBlocked:false,walkOwner(p){log.push('walk');at={...p,yaw:0};return ()=>{};}};
  const brain={poses:[{id:'狗-1',x:0,y:0,playArrived:true}],playMove:()=>({}),playPoint:p=>p,ownsMove:()=>true,playEnd(){},playTrick:()=>({done:true})};
  const play={game:{},canTouch:()=>true,runCommand:()=>(tries++?{state:'done'}:{state:'fail',detail:'狗狗無法靠近'})};
  const ticket={state:'running',progress(){},fail(r){this.state='fail';this.why=r;},done(){this.state='done';}};
  dogPet({kind:'pet',dog:0},{brain:()=>brain,fpv,play},ticket);
  for(let i=0;i<60&&ticket.state==='running';i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(ticket.state,'done',ticket.why);
  assert.deepEqual([log,tries],[['walk'],2]);
});

test('摸摸 cut short by a walk neither calls the second dog nor drags him back to the iPad',async()=>{
  let at={x:840,y:340,yaw:0},busy=true;const log=[];
  const fpv={get playOwner(){return at;},get ownerActivity(){return busy?{id:'pad'}:null;},playBlocked:false,
    walkOwner(){busy=false;return ()=>{};},startScene:id=>log.push('scene '+id)};
  const brain={poses:[{id:'狗-1',x:0,y:0,playArrived:true},{id:'狗-2',x:0,y:90,playArrived:true}],playMove:()=>({}),playPoint:p=>p,ownsMove:()=>true,playEnd(){},playTrick:()=>({done:true})};
  const play={game:{},canTouch:()=>true,runCommand:(a,id)=>{log.push(id);at={x:750,y:340,yaw:0};return {state:'done'};}};
  const ticket={state:'running',progress(){},fail(r){this.state='fail';this.why=r;},done(){this.state='done';}};
  dogPet({kind:'pet',dog:2},{brain:()=>brain,fpv,play},ticket);
  for(let i=0;i<60&&ticket.state==='running';i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(ticket.state,'done',ticket.why);
  assert.deepEqual(log,['狗-1']);
});

test('a word for the dogs from the overview takes him indoors first, then does it',()=>{
  for(const kind of ['sit','call','fetch','search','meal','pet']){
    const log=[];
    const fpv={active:false,setActive(on){this.active=on;log.push('indoors');},playOwner:null};
    const play={game:{},sync:()=>log.push('sync'),runCommand:a=>{log.push('play '+a);return {state:'done'};}};
    const brain={poses:[{id:'狗-1'}],playTrick:(id,a)=>{log.push('trick '+a);return {done:false};},ownsMove:()=>true,playEnd(){}};
    dispatch({kind,dog:0,label:kind},{fpv,play,brain:()=>brain,allowed:()=>true});
    assert.deepEqual(log.slice(0,2),['indoors','sync'],kind);
    assert.ok(log.length>2,kind+' is then done');
  }
});
test('outside the living room 摸摸 walks there without first trying and refusing',async()=>{
  let at={x:600,y:450,yaw:0};const log=[];
  const fpv={get playOwner(){return at;},ownerActivity:null,playBlocked:false,walkOwner(p){log.push('walk');at={...p,yaw:0};return ()=>{};}};
  const brain={poses:[{id:'狗-1',x:0,y:0,playArrived:true}],playMove:()=>({}),playPoint:p=>p,ownsMove:()=>true,playEnd(){},playTrick:()=>({done:true})};
  const play={game:{},canTouch:()=>true,roomFor:()=>at.x>=640,runCommand:()=>{log.push('touch');return {state:'done'};}};
  const ticket={state:'running',progress(){},fail(r){this.state='fail';this.why=r;},done(){this.state='done';}};
  dogPet({kind:'pet',dog:0},{brain:()=>brain,fpv,play},ticket);
  for(let i=0;i<60&&ticket.state==='running';i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(ticket.state,'done',ticket.why);
  assert.deepEqual(log,['walk','touch']);
});
