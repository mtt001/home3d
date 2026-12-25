import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkoutTracker,workoutSnapshot,MIN_SECONDS} from './workout_tracker.js';

const frame=(move='squat',seconds=0,extra={})=>({
  move,seconds,length:1,loops:0,active:true,preparing:false,ending:false,paused:false,rate:1,...extra
});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected);
const midnight=Date.parse('2026-12-25T16:00:00Z');

test('active time crosses Taipei midnight and a partial set is saved once',()=>{
  const rows=[],tracker=createWorkoutTracker(r=>rows.push(r));
  tracker.select('fitness-set');
  const long=n=>frame('squat',n,{length:30});
  for(let i=0;i<120;i++)tracker.tick(long(i*.1),long((i+1)*.1),.1,midnight-5950+i*100);
  tracker.finish();tracker.finish();
  assert.equal(rows.length,1);
  near(rows[0].seconds,12);
  near(rows[0].days['2026-12-25'],6.05);
  near(rows[0].days['2026-12-26'],5.95);
  assert.deepEqual(rows[0].moves,[]);
});

test('pause, hidden frames, transitions and rest do not count',()=>{
  const rows=[],tracker=createWorkoutTracker(r=>rows.push(r));
  tracker.select('fitness-set');
  tracker.tick(frame('squat',.2,{paused:true}),frame('squat',.2,{paused:true}),.1,midnight);
  tracker.tick(frame('squat',.2),frame('squat',.2),0,midnight);
  tracker.tick(frame('squat',0,{preparing:true}),frame('squat',0,{preparing:true}),.1,midnight);
  tracker.tick(frame('rest',.2),frame('rest',.3),.1,midnight);
  tracker.finish();
  assert.equal(rows.length,0);
});

test('natural completions and half speed use real elapsed time',()=>{
  const rows=[],tracker=createWorkoutTracker(r=>rows.push(r));
  tracker.select('course-3');
  tracker.tick(frame('squat',.95),frame('pushup',0,{preparing:true}),.1,midnight);
  tracker.tick(frame('pushup',.2,{rate:.5}),frame('pushup',.25,{rate:.5}),.1,midnight+100);
  tracker.finish();
  assert.equal(rows[0].id,'course-3');
  assert.deepEqual(rows[0].moves,['squat']);
  near(rows[0].seconds,.15);
});

test('programme switches flush the previous partial session',()=>{
  const rows=[],tracker=createWorkoutTracker(r=>rows.push(r));
  tracker.select('squat');
  tracker.tick(frame('squat',.95),frame('pushup',0,{preparing:true}),.1,midnight);
  tracker.select('yoga-set');
  tracker.finish();
  assert.equal(rows.length,1);
  assert.equal(rows[0].id,'squat');
});

test('snapshot copies mutable exercise state',()=>{
  const state={move:'squat',seconds:1,course:{phase:1},playback:{rate:.5},active:true};
  const snap=workoutSnapshot(state,[{id:'squat',seconds:4}]);
  state.seconds=2;state.course.phase=2;state.playback.rate=1;
  assert.equal(snap.seconds,1);assert.equal(snap.phase,1);assert.equal(snap.rate,.5);
  assert.equal(snap.length,4);
});

import {createExercise,FITNESS,WARMUP,STRETCH} from './avatar_exercise.js';
test('the real course logs exactly the end card and replays its timed programme',()=>{
  const player=createExercise({routine:FITNESS,coached:true});
  player.start();player.update(.02);
  const rows=[],log=createWorkoutTracker(row=>rows.push(row));
  assert.ok(player.goTo('course-1'));
  log.select('course-1');
  const snap=()=>workoutSnapshot(player.state,player.routine);
  for(let i=0;player.running&&i<10000;i++){
    const before=snap();
    player.update(.1);
    log.tick(before,snap(),.1,midnight+i*100);
    if(player.state.ending)log.finish();
  }
  assert.equal(player.running,false);
  assert.equal(rows.length,1);
  near(rows[0].seconds,player.state.summary.seconds);
  assert.deepEqual(rows[0].moves,[...WARMUP.map(m=>m.id),'jog','easeMarch',...STRETCH.map(m=>m.id)]);
  player.start();assert.ok(player.goTo(rows[0].id));assert.equal(player.state.course.minutes,1);
});

test('opening a programme and leaving at once is not a workout',()=>{
  const rows=[],tracker=createWorkoutTracker(r=>rows.push(r));
  const long=n=>frame('squat',n,{length:30});
  const run=n=>{tracker.select('fitness-set');for(let i=0;i<n;i++)tracker.tick(long(i*.1),long((i+1)*.1),.1,midnight+i*100);tracker.finish();};
  run(MIN_SECONDS*10-5);assert.equal(rows.length,0);
  run(MIN_SECONDS*10+5);assert.equal(rows.length,1);
});
