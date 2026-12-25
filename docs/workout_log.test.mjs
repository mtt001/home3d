import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkoutLog} from './workout_log.js';

function storage(){
  const m=new Map();
  return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,
    getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
}
const ms=s=>Date.parse(s);
const noon=d=>ms(d+'T12:00:00+08:00');
const rec=(id,day,seconds=60)=>({id,label:'熱身・Warm-up',start:noon(day),end:noon(day)+seconds*1000,
  seconds,moves:['squat'],days:{[day]:seconds}});

test('Taipei seven days, midnight split, partial sets, streak and ordering',()=>{
  const s=storage(), now=noon('2026-12-25'), log=createWorkoutLog(()=>s,()=>now);
  log.saveWorkout(rec('a','2026-12-22'));
  log.saveWorkout(rec('b','2026-12-23'));
  const split={...rec('c','2026-12-24',90),start:ms('2026-12-24T23:59:30+08:00'),
    end:ms('2026-12-25T00:01:00+08:00'),days:{'2026-12-24':30,'2026-12-25':60}};
  assert.equal(log.saveWorkout(split),true);
  const v=log.workoutSummary();
  assert.deepEqual(v.days.map(d=>d.seconds),[0,0,0,60,60,30,60]);
  assert.equal(v.seconds,210);assert.equal(v.streak,4);
  assert.equal(v.last.id,'c');assert.deepEqual(v.records.map(r=>r.id),['c','b','a']);
  assert.equal(v.persistent,true);
  assert.equal(log.workoutSummary(noon('2026-12-26')).streak,4);
  assert.equal(log.workoutSummary(noon('2026-12-27')).streak,0);
});

test('independent tabs, repeat id, clear and stale readers',()=>{
  const s=storage(), day='2026-12-25', a=createWorkoutLog(()=>s,()=>noon(day)),
    b=createWorkoutLog(()=>s,()=>noon(day));
  a.saveWorkout(rec('a',day));b.saveWorkout(rec('b',day));
  assert.equal(a.workoutSummary().seconds,120);
  b.saveWorkout(rec('b',day));assert.equal(a.workoutSummary().seconds,120);
  assert.equal(b.clearWorkouts(),true);
  assert.equal(a.workoutSummary().last,null);
  a.saveWorkout(rec('c',day));
  assert.deepEqual(b.workoutSummary().records.map(r=>r.id),['c']);
});

test('damaged records are isolated and invalid input cannot create records',()=>{
  const s=storage(), day='2026-12-25', log=createWorkoutLog(()=>s,()=>noon(day));
  log.saveWorkout(rec('ok',day));
  const key=s.key(0);
  s.setItem(key+'bad','{broken');
  s.setItem(key+'other',JSON.stringify({seconds:'bad'}));
  assert.equal(log.workoutSummary().seconds,60);
  for(const bad of [null,{...rec('x',day),seconds:-1},
    {...rec('x',day),days:{'2026-02-30':60}},
    {...rec('x',day),days:{[day]:2}}, {...rec('x',day),moves:[null]}])
    assert.equal(log.saveWorkout(bad),false);
});

test('unavailable and full storage retain session data and report failure',()=>{
  const s=storage(), day='2026-12-25';
  const blocked={...s,setItem(){throw Error('quota');}};
  const log=createWorkoutLog(()=>blocked,()=>noon(day));
  assert.equal(log.saveWorkout(rec('a',day)),false);
  assert.equal(log.workoutSummary().seconds,60);
  assert.equal(log.workoutSummary().persistent,false);
  assert.equal(log.clearWorkouts(),false);
  assert.equal(log.workoutSummary().seconds,0);
  const privateLog=createWorkoutLog(()=>{throw Error('denied');},()=>noon(day));
  assert.equal(privateLog.saveWorkout(rec('b',day)),false);
  assert.equal(privateLog.workoutSummary().last.id,'b');
});

test('retention and clock rollback preserve future records without counting them today',()=>{
  const s=storage(), day='2026-12-25';let now=noon(day);
  const log=createWorkoutLog(()=>s,()=>now);
  log.saveWorkout(rec('old','2026-09-01'));
  log.saveWorkout(rec('future',day));
  now=noon('2026-12-24');
  log.saveWorkout({...rec('back','2026-12-24'),end:now-1000});
  assert.equal(log.workoutSummary().seconds,60);
  now=noon(day);
  assert.equal(log.workoutSummary().seconds,120);
  assert.equal(log.workoutSummary().records.some(r=>r.id==='old'),false);
  assert.equal(createWorkoutLog(()=>s,()=>now).workoutSummary().seconds,120);
});

test('repeated programmes retain each session across tabs and retries',()=>{
  const s=storage(), day='2026-12-25', a=createWorkoutLog(()=>s,()=>noon(day)),
    b=createWorkoutLog(()=>s,()=>noon(day));
  const first=rec('warmup',day);
  const second={...first,start:first.start+3600000,end:first.end+3600000};
  a.saveWorkout(first);b.saveWorkout(second);
  b.saveWorkout(first);a.saveWorkout(second);
  const summary=a.workoutSummary();
  assert.equal(summary.seconds,120);
  assert.deepEqual(summary.records.map(r=>r.id),['warmup','warmup']);
  assert.equal(summary.last.start,second.start);
  assert.equal(b.workoutSummary().seconds,120);
});

test('last survives the week window and expired records are pruned on read',()=>{
  const s=storage(), day='2026-12-25';let now=noon('2026-10-01');
  const log=createWorkoutLog(()=>s,()=>now);
  log.saveWorkout(rec('older','2026-10-01'));
  s.setItem('unrelated','keep');
  now=noon(day);
  assert.equal(log.workoutSummary().seconds,0);
  assert.equal(log.workoutSummary().last.id,'older');
  now=noon('2027-01-01');
  assert.equal(log.workoutSummary().last,null);
  assert.equal(s.length,1);
  assert.equal(s.getItem('unrelated'),'keep');
});

test('expired storage is freed before a quota-limited write',()=>{
  const s=storage();let now=noon('2026-08-01');
  const limited={get length(){return s.length;},key:i=>s.key(i),
    getItem:k=>s.getItem(k),removeItem:k=>s.removeItem(k),
    setItem(k,v){if(s.getItem(k)===null&&s.length>=2)throw Error('quota');s.setItem(k,v);}};
  const log=createWorkoutLog(()=>limited,()=>now);
  log.saveWorkout(rec('old1','2026-08-01'));log.saveWorkout(rec('old2','2026-08-01'));
  now=noon('2026-12-25');
  assert.equal(log.saveWorkout(rec('new','2026-12-25')),true);
  assert.equal(log.workoutSummary().last.id,'new');
  assert.equal(s.length,1);
});

test('expired memory is pruned and failed clear cannot resurrect old storage',()=>{
  const s=storage();let now=noon('2026-08-01'), blocked=false;
  const wrapper={get length(){return s.length;},key:i=>s.key(i),getItem:k=>s.getItem(k),
    removeItem:k=>s.removeItem(k),setItem(k,v){if(blocked)throw Error('quota');s.setItem(k,v);}};
  const log=createWorkoutLog(()=>wrapper,()=>now);
  log.saveWorkout(rec('stored','2026-08-01'));
  blocked=true;
  log.saveWorkout(rec('memory','2026-08-01'));
  now=noon('2026-12-25');
  assert.equal(log.workoutSummary().last,null);
  assert.equal(log.clearWorkouts(),false);
  blocked=false;
  log.saveWorkout(rec('after','2026-12-25'));
  assert.deepEqual(log.workoutSummary().records.map(r=>r.id),['after']);
});

test('the sheet shows its sections although the page hides bare ones',()=>{
  const page=readFileSync(new URL('./index.html',import.meta.url),'utf8');
  const css=readFileSync(new URL('./workout_history.css',import.meta.url),'utf8');
  assert.match(page,/section\s*\{[^}]*display:\s*none/);
  assert.match(css,/\.workout-history section\{[^}]*display:block/);
});
