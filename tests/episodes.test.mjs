// The plan's episodes (Living Home 2.0 P3) from start to end, with the real reader, planner,
// dispatcher and coming-home care. The house, the owner and the dogs are stand-ins that move at
// once; what they look like is checked in the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {read,createPlans} from '../docs/activity_plan.js';
import {understand} from '../docs/companion.js';
import {match} from '../docs/voice_match.js';
import {guardedSpeech,speechGuard} from '../docs/voice_safety.js';
import {command} from '../docs/command_feedback.js';
import {createCare,IDS} from '../docs/dog_care.js';

const interpret=(t,d)=>speechGuard(t)==='meal'?{options:guardedSpeech([t]).choices}:understand(t,d);
const resolve=said=>{
  const g=guardedSpeech(said,match,interpret);if(g)return g;
  for(const t of said){const r=interpret(t);if(r.steps)return {result:r};}
  return match(said,interpret)||{};
};
const stepsOf=text=>{
  const r=read(text,{interpret,resolve})??resolve([text]).result;
  assert.ok(r?.steps&&!r.steps.some(s=>s.unclear),text+' '+JSON.stringify(r));
  return r.steps;
};

function house({at='2026-12-24T03:00:00Z',shown=null,wet=true}={}){
  let now=Date.parse(at),tickPlan,walking=false,walkLeft=0,gesture=null,goal=null,held=false;
  const log=[],owner={x:905,y:560,yaw:0},stage={dataset:{},querySelector:()=>null};
  const page={hidden:false,documentElement:{dataset:{home3dDrawn:'1'}},
    body:{classList:{contains:c=>c==='journey-active'&&walking}},
    querySelector:s=>s==='.journey-transport button:last-child'?{click(){walking=false;log.push('walk ended');}}:null};
  const dogs=IDS.map((id,i)=>({id,x:760,y:232-i*30,playArrived:true,token:null}));
  const brain={poses:dogs,playPoint:p=>({x:p.x,y:p.y}),
    playMove(id,p,v,token){const d=dogs.find(q=>q.id===id);d.token=token;d.goal=p;d.playArrived=false;return true;},
    playHold(id,h,state,watchFetch,token){const d=dogs.find(q=>q.id===id);d.token=token??{state};/* as the real brain: a new one unless given */d.goal=null;d.playArrived=true;return true;},
    playEnd(t){for(const d of dogs)if(d.token===t){d.token=null;d.goal=null;}},
    ownsMove:t=>dogs.some(d=>d.token===t),isPlaying:id=>!!dogs.find(d=>d.id===id).token,
    bowlFor:id=>({point:{x:700+(id===IDS[0]?0:80),y:300},heading:0})};
  const scene=id=>{fpv.ownerScene=id;fpv.ownerActivity=id&&{id,t:0};};
  const fpv={active:true,ownerScene:null,ownerActivity:null,
    get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},get workoutState(){return null;},
    walkOwner(p){goal=p;return ()=>{goal=null;};},setPlayActor(a){gesture=a?.gesture??null;},setActive(){},
    holdLife(on){held=on;},stopOwner(){scene(null);stage.dataset.fpvWorkout='';},
    startScene(id){log.push(id);scene(id);return {state:'done'};},
    chooseExercise(id){log.push(id);scene(null);stage.dataset.fpvWorkout='1';return {state:'done'};},
    runOwnerCommand(kind){log.push(kind);scene(kind);return {state:'done'};}};
  const props={holding:'',rail:true,hang(on){this.rail=on;},tool(n,inHand){this.holding=inHand?n:'';},
    reset(){this.holding='';this.rail=true;},place(){},hookPoint:o=>o,basketPoint:o=>o};
  const vec=()=>({x:0,y:0,z:0,set(){return this;},copy(){return this;}});
  const care=createCare({fpv,brain:()=>brain,groups:new Map(),resume(){},hour:()=>shown??new Date(now+8*3600000).getUTCHours(),
    T:{Vector3:function(){return vec();}}},props);
  const play={game:{},runCommand(kind){log.push(kind);return command(kind,kind,t=>{
    if(kind==='walk'){walking=true;walkLeft=20;}
    t.done();
  });}};
  const ctx={fpv,stage,play,brain:()=>brain,allowed:()=>!walking,
    care:{care,bath:{hour:()=>shown},command:(kind,dog)=>{
      log.push(kind);
      return command('care',kind,t=>{const why=care.start(kind==='groom'?'brush':kind,
        {dogs:dog===0||dog===1?[IDS[dog]]:IDS,ticket:t});if(why)t.fail(why);},'care');
    }}};
  let items=[];
  globalThis.document=page;
  const plans=createPlans(ctx,{card:p=>{if(p.items.length)items=p.items;},every:f=>{tickPlan=f;return 1;},stopEvery(){},now:()=>now});
  function tick(dt=.2){
    now+=dt*1000;
    if(!page.hidden){   // the picture stands still while the page is hidden
      if(walking&&(walkLeft-=dt)<=0){walking=false;command('care','home',t=>care.start('home',{wet,resume:false,ticket:t}),'care');log.push('home care');}
      if(goal){Object.assign(owner,goal);goal=null;}
      // Dogs walk 92 cm a second, so two sent off together stay together.
      for(const d of dogs)if(d.goal){
        const dx=d.goal.x-d.x,dy=d.goal.y-d.y,far=Math.hypot(dx,dy),go=Math.min(far,92*dt);
        if(far){d.x+=dx/far*go;d.y+=dy/far*go;}
        if(far<=go){d.goal=null;d.playArrived=true;}
      }
      if(fpv.ownerActivity)fpv.ownerActivity.t+=dt;
      gesture=null;care.tick(dt);
          }
    tickPlan?.();
  }
  const run=(seconds,until)=>{for(let i=0;i<seconds*5;i++){if(until?.())return true;tick();}return !!until?.();};
  const rest=()=>{
    run(3);   // hands come away
    assert.equal(plans.active,false,'no list left');
    assert.equal(care.active,false,'care over');
    assert.equal(props.holding,'','nothing in his hands');
    assert.equal(props.rail,true,'leads back on the rail');
    assert.equal(gesture,null,'no pose or camera shot held');
    assert.equal(walking,false);
    assert.equal(held,false,'life mode is free again');
    assert.deepEqual(dogs.filter(d=>d.token?.care&&d.goal).map(d=>d.id),[],'no dog still being sent about');
    assert.deepEqual(dogs.filter(d=>d.token?.care).map(d=>d.id),[],'no dog left held');
  };
  const current=()=>items.find(i=>i.state==='now');
  return {plans,log,dogs,care,fpv,stage,page,run,rest,current,get items(){return items;},
    get walking(){return walking;},props};
}
const done=h=>h.run(2400,()=>!h.plans.active&&!h.care.active);
const EPISODES={
  rainy:{said:'帶狗去散步，回來擦腳、喝水、梳毛',kinds:['walk','drink','groom']},
  exercise:{said:'打太極，伸展，喝水，擦汗，摸摸瑪吉',kinds:['taichi','stretch','drink','towel','pet']},
  evening:{said:'煮晚餐，吃飯，餵狗，看電視',kinds:['cook','eat','meal','tv']}
};

for(const [name,{said,kinds}] of Object.entries(EPISODES)){
  test(name+' day: every step runs, in order, and everything is put back',()=>{
    const h=house();const steps=stepsOf(said);
    assert.deepEqual(steps.map(s=>s.kind),kinds);
    h.plans.go(steps);done(h);
    assert.deepEqual(h.items.map(i=>i.state),kinds.map(()=>'done'),JSON.stringify(h.items.map(i=>i.why)));
    h.rest();
  });
  // Cancel once at every joint: when each step is under way.
  for(const [joint,kind] of kinds.entries()){
    const reach=h=>{h.plans.go(stepsOf(said));assert.ok(h.run(1200,()=>h.current()?.step.kind===kind),'reached '+kind);h.run(1);};
    test(name+': 停止 at step '+(joint+1)+' '+kind,()=>{
      const h=house();reach(h);
      h.plans.go([{kind:'stop',label:'停止'}]);h.run(3);
      h.rest();assert.equal(h.fpv.ownerScene,null);assert.notEqual(h.stage.dataset.fpvWorkout,'1');
    });
    test(name+': a new command at step '+(joint+1)+' '+kind,()=>{
      const h=house();reach(h);
      h.plans.go([{kind:'read',label:'看書'}]);
      if(h.plans.ask)h.plans.actions.answer(true);
      h.run(5);
      assert.ok(h.log.includes('read'),h.log.join(' '));
      done(h);h.rest();
    });
    test(name+': page hidden 30 s at step '+(joint+1)+' '+kind,()=>{
      const h=house();reach(h);
      const before=h.items.map(i=>i.state);
      h.page.hidden=true;h.run(30);
      assert.deepEqual(h.items.map(i=>i.state),before,'nothing moved on while hidden');
      h.page.hidden=false;done(h);
      assert.ok(h.items.every(i=>i.state==='done'),JSON.stringify(h.items.map(i=>[i.label,i.why])));
      h.rest();
    });
  }
}

test('停止 while he is out, and during the care at the door',()=>{
  for(const when of [h=>h.walking,h=>h.care.stepId==='paw']){
    const h=house();h.plans.go(stepsOf(EPISODES.rainy.said));
    assert.ok(h.run(600,()=>when(h)));
    h.plans.actions.cancel();h.run(3);h.rest();
  }
});
test('coming in one behind the other, the one ahead gets clear before the other sets off',()=>{
  const h=house();h.plans.go(stepsOf(EPISODES.rainy.said));
  assert.ok(h.run(600,()=>h.care.stepId==='arrive'));h.run(1);
  const [a,b]=h.dogs,apart=Math.hypot(a.x-b.x,a.y-b.y);
  assert.ok(apart>=45,'after a second '+Math.round(apart)+' cm');
  h.plans.actions.cancel();
});
// Owner 12/25: what the user asks for is not bound by the hour.
test('asked for after 21:00 on the house clock, the dog steps are done as by day',()=>{
  const h=house({shown:21});h.plans.go(stepsOf(EPISODES.evening.said));done(h);
  assert.deepEqual(h.items.map(i=>i.state),['done','done','done','done'],JSON.stringify(h.items.map(i=>i.why)));
  assert.ok(h.log.includes('meal')||h.log.includes('feed'),h.log.join(' '));
});
