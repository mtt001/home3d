import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkoutTracker,workoutSnapshot} from './workout_tracker.js';

const frame=(move='squat',seconds=0,extra={})=>({
  move,seconds,length:1,loops:0,active:true,preparing:false,ending:false,paused:false,rate:1,...extra
});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' != '+expected);
const midnight=Date.parse('2026-12-25T16:00:00Z');

test('active time crosses Taipei midnight and a partial set is saved once',()=>{
  const rows=[],tracker=createWorkoutTracker(r=>rows.push(r));
  tracker.select('fitness-set');
  tracker.tick(frame('squat',.1),frame('squat',.2),.1,midnight+.05*1000);
  tracker.finish();tracker.finish();
  assert.equal(rows.length,1);
  near(rows[0].seconds,.1);
  near(rows[0].days['2026-12-25'],.05);
  near(rows[0].days['2026-12-26'],.05);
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
  tracker.tick(frame('squat',.1),frame('squat',.2),.1,midnight);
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
