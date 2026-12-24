import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
// 出發 in the 散步路線 panel while indoors (iPad, 12/24): the full-screen indoor stage hid 回家, 暫停 and 結束.
function run(sets,sails){
  const src=read('./journey_player.js'),from=src.indexOf('  start.onclick=async()=>{'),to=src.indexOf('  async function depart(){');
  assert.ok(from>0&&to>from);
  const log=[];
  const make=new Function('log','sets','sails',`let data={},starting=false,active=false,whenEnded=null;const start={};
    const leaveIndoors=()=>{log.push('leave');return sets?()=>log.push('back'):null;};
    ${src.slice(from,to)}
    async function depart(){log.push('depart');active=sails;}
    return {go:()=>start.onclick(),end:()=>whenEnded?.()};`);
  return {log,...make(log,sets,sails)};
}
test('the panel start leaves the indoor view before it sets out, and returns at the end',async()=>{
  const w=run(true,true);await w.go();
  assert.deepEqual(w.log,['leave','depart']);
  w.end();assert.deepEqual(w.log,['leave','depart','back']);
});
test('a walk that cannot start goes straight back indoors',async()=>{
  const w=run(true,false);await w.go();assert.deepEqual(w.log,['leave','depart','back']);
});
test('nothing extra when the indoor view was not open',async()=>{
  const w=run(false,true);await w.go();w.end();assert.deepEqual(w.log,['leave','depart']);
});
test('the page passes the indoor view to the walk',()=>{
  assert.match(read('../index.html'),/leaveIndoors:\(\)=>\{if\(!fpv\.active\)return null;fpv\.setActive\(false\);/);
});

// Review case: 「先做伸展再看電視」, then 出發 while the walk loads. TV must not reopen the indoor view over it.
test('a running plan and 今天的安排 wait from the tap on 出發 until the walk ends',async()=>{
  const {createPlans}=await import('../activity_plan.js');
  const {blocked}=await import('../day_view.js');
  const marks=new Set(),was=globalThis.document;
  globalThis.document={createElement:()=>({style:{}}),documentElement:{dataset:{home3dDrawn:'1'}},querySelector:()=>null,
    body:{classList:{add:c=>marks.add(c),remove:c=>marks.delete(c),contains:c=>marks.has(c)}}};
  try{
    for(const sails of [true,false]){
      marks.clear();
      let ms=Date.parse('2026-12-24T04:00:00Z'),tick,arrive;const log=[],stage={dataset:{}};
      const fpv={active:true,ownerScene:null,ownerActivity:null,holdLife(){},stopOwner(){delete stage.dataset.fpvWorkout;},
        setActive(on){this.active=on;log.push(on?'indoors':'left');if(!on)this.stopOwner();},
        chooseExercise(){stage.dataset.fpvWorkout='1';return {state:'done'};},
        runOwnerCommand(){this.setActive(true);log.push('tv');return {state:'done'};}};
      const ctx={fpv,stage,allowed:()=>true,play:{game:{}}};
      const plans=createPlans(ctx,{every:f=>{tick=f;return 1;},stopEvery(){},now:()=>ms});
      const run=s=>{for(let i=0;i<s*5;i++){ms+=200;tick?.();}};
      plans.go(['stretch','tv'].map(kind=>({kind,label:kind})));run(5);
      const src=read('./journey_player.js'),from=src.indexOf('  start.onclick=async()=>{'),to=src.indexOf('  async function depart(){');
      const walk=new Function('leaveIndoors','depart',`let data={},starting=false,active=false,whenEnded=null;const start={};
        ${src.slice(from,to).replace('await depart()','await depart(v=>{active=v;})')}
        return {go:()=>start.onclick(),end:()=>whenEnded?.()};`)(
        ()=>{fpv.setActive(false);return ()=>fpv.setActive(true);},
        async set=>{await new Promise(r=>{arrive=r;});if(sails){marks.add('journey-active');set(true);}});
      const going=walk.go();
      run(8);
      assert.ok(!log.includes('tv'),'nothing opens while the walk loads');
      assert.match(blocked(ctx),/散步/);
      arrive();await going;
      if(sails){
        run(8);assert.ok(!log.includes('tv'),'nothing opens during the walk');
        marks.delete('journey-active');walk.end();
      }
      run(8);
      assert.ok(log.includes('tv'),sails?'television follows the walk':'television follows when the walk cannot start');
      assert.equal(blocked(ctx),'');
      assert.equal(marks.size,0);
      plans.actions.cancel();
    }
  }finally{globalThis.document=was;}
});

test('停 while the walk loads presses the loading panel\'s own 取消, spoken or as a list step',async()=>{
  const {createPlans}=await import('../activity_plan.js');
  const {dispatch}=await import('../nl_actions.js');
  const marks=new Set(),pressed=[],was=globalThis.document;
  globalThis.document={documentElement:{dataset:{home3dDrawn:'1'}},body:{classList:{contains:c=>marks.has(c)}},
    querySelector:s=>({click:()=>pressed.push(s)})};
  try{
    const fpv={holdLife(){},stopOwner(){}};
    let walkTicket;
    const ctx={fpv,allowed:()=>true,stage:{dataset:{}},play:{game:{}},
      companion:{handle:step=>step.kind==='walk'?{state:'running',cancel(){},then(){}}:{state:'done',cancel(){}}}};
    marks.add('journey-starting');
    dispatch({kind:'stop',label:'停'},ctx);
    assert.deepEqual(pressed,['.journey-loading button']);
    pressed.length=0;
    const plans=createPlans(ctx,{every:()=>1,stopEvery(){},now:()=>Date.parse('2026-12-24T04:00:00Z')});
    plans.go([{kind:'walk',label:'散步'},{kind:'drink',label:'喝水'}]);
    plans.actions.cancel();
    assert.deepEqual(pressed,['.journey-loading button']);
    // Under way, it is the walk's own 結束 as before.
    pressed.length=0;marks.add('journey-active');
    dispatch({kind:'stop',label:'停'},ctx);
    assert.deepEqual(pressed,['.journey-transport button:last-child']);
  }finally{globalThis.document=was;}
});

test('停 after the loading panel has closed still ends the walk as soon as it is up',async()=>{
  const {stopWalk}=await import('../nl_actions.js');
  const marks=new Set(['journey-starting']),pressed=[],later=[];
  const page={body:{classList:{contains:c=>marks.has(c)}},querySelector:s=>({click:()=>pressed.push(s)})};
  const run=()=>later.splice(0).forEach(f=>f());
  stopWalk(page,f=>later.push(f));
  run();run();   // nothing to cancel any more, and the walk is not up yet
  assert.deepEqual(pressed,['.journey-loading button']);
  marks.add('journey-active');run();
  assert.deepEqual(pressed.slice(1),['.journey-transport button:last-child']);
  assert.equal(later.length,0);
  // Cancelled in time: nothing further.
  marks.delete('journey-active');pressed.length=0;
  stopWalk(page,f=>later.push(f));marks.delete('journey-starting');run();
  assert.deepEqual(pressed,['.journey-loading button']);assert.equal(later.length,0);
});
