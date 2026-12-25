// Owner 12/25: what is asked for runs at any hour. Commands, sentences, games, walks, sound, and back to bed.
import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from './nl_grammar.js';
import {dispatch} from './nl_actions.js';
import {createBus} from './command_feedback.js';
import {fromBed} from './dog_play.js';

const at=hour=>Date.UTC(2026,11,25)+(hour-8)*3600000;
const NIGHT=[22.5,2];
const ticket=()=>({state:'running',detail:'',progress(){},done(){this.state='done';},fail(r){this.state='fail';this.detail=r;},cancel(){this.state='cancel';}});
const SENTENCES=[...readFileSync(new URL('./nl_grammar.js',import.meta.url),'utf8').match(/const examples=\[([\s\S]*?)\n  \.\.\.names/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
const CLOCK_WORDS=/晚上|夜裡|點後|太晚|天還沒亮|睡覺時間/;

/** Where a sentence goes: every call into the page, and every reason given for not doing it. */
function route(text,hour){
  mock.timers.enable({apis:['Date','setTimeout'],now:at(hour)});
  const log=[],why=[];
  const spy=name=>new Proxy(function(){},{get:(_,k)=>k==='then'?undefined:spy(name+'.'+String(k)),
    apply:(_,__,args)=>{log.push(name+'('+args.filter(a=>typeof a==='string').join()+')');return spy(name+'()');}});
  const fpv={active:true,playOwner:{x:800,y:300,yaw:0},ownerActivity:{id:'sleep'},playBlocked:false,
    startScene:id=>log.push('startScene '+id),runOwnerCommand:k=>log.push('owner '+k),chooseExercise:k=>log.push('exercise '+k),
    coachWorkout:()=>true,setActive(){},walkOwner:()=>()=>{},stopOwner(){}};
  const ctx={fpv,allowed:()=>true,play:{runCommand:k=>log.push('play '+k),sync(){}},games:{command:k=>log.push('game '+k)},
    care:{command:k=>log.push('care '+k)},companion:undefined,solar:s=>log.push('solar '+s.kind),brain:()=>null,stage:spy('stage')};
  try{
    for(const step of parse(text).steps??[]){
      const r=dispatch(step,ctx);
      if(r?.ticket?.state==='fail'||r?.state==='fail')why.push((r.ticket??r).detail);
    }
  }catch(e){log.push('threw '+e.constructor.name);}
  finally{mock.timers.reset();}
  return {log,why};
}

test('every example sentence goes the same way at 22:30 and 02:00 as at noon, with no clock reason',()=>{
  assert.ok(SENTENCES.length>50,String(SENTENCES.length));
  for(const text of SENTENCES){
    const noon=route(text,12);
    for(const hour of NIGHT){
      const night=route(text,hour);
      assert.deepEqual(night,noon,text+' at '+hour);
      for(const why of night.why)assert.doesNotMatch(why??'',CLOCK_WORDS,text);
    }
  }
});

test('the play menu in bed: a call leaves him lying, what needs him gets him up first',()=>{
  for(const hour of NIGHT)for(const action of ['call','pet','place','search','meal','fetch','stop']){
    mock.timers.enable({apis:['Date'],now:at(hour)});
    try{
      let released=0,ran=0,settling=true;
      const fpv={ownerActivity:{id:'sleep'},playOwner:{x:900,y:200,yaw:0},releaseOwner(){released++;},get ownerSettling(){return settling?'起身':null;}};
      const moves=[],brain={guiding:false,poses:[{id:'狗-1',x:0,y:0},{id:'狗-2',x:0,y:50}],playMove:(id)=>(moves.push(id),true),playEnd(){},ownsMove:()=>true};
      const t=ticket(),waits=[];
      const took=fromBed(action,'',{fpv,brain,visible:()=>true},t,()=>ran++,f=>waits.push(f));
      if(action==='stop'){assert.equal(took,false);continue;}
      assert.ok(took);
      if(action==='call'){assert.equal(t.external,true);assert.equal(released,0);assert.equal(moves.length,2);t.stop?.();continue;}
      assert.deepEqual([released,ran],[1,0],action+': he is still getting up');
      assert.equal(t.stepping,true,'the play ticket waits for him to get up');
      settling=false;waits.shift()();
      assert.equal(t.stepping,false);
      assert.equal(ran,1,action);
    }finally{mock.timers.reset();}
  }
});

test('bed call retains its external ticket through arrival',()=>{
  mock.timers.enable({apis:['setTimeout']});
  try {
    const poses=[{id:'狗-1',playArrived:false},{id:'狗-2',playArrived:false}];
    const brain={poses,playMove:()=>true,ownsMove:()=>true,playTrick:()=>({}),playEnd(){}};
    const fpv={ownerActivity:{id:'sleep'},playOwner:{x:800,y:300,yaw:0}};
    const bus=createBus();
    const t=bus('call','叫過來',ticket=>fromBed('call','',{fpv,brain,visible:()=>true},ticket,()=>{}));
    assert.equal(t.external,true);
    mock.timers.tick(250);assert.equal(t.state,'running');
    poses.forEach(p=>p.playArrived=true);
    mock.timers.tick(100);assert.equal(t.state,'done');
  } finally {mock.timers.reset();}
});
