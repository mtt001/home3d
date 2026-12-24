import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS,AREAS,TRAINING_AREAS,workoutPulse,moveLength} from './avatar_exercise.js';

const start=id=>{
  const ex=createExercise({routine:FITNESS,coached:true});
  ex.start();
  if(id) assert.ok(ex.goTo(id));
  return ex;
};
const tick=(ex,n)=>{let s;for(let i=0;i<n;i++)s=ex.update(.05);return s;};

test('four bilingual area sets use existing moves and finish once',()=>{
  assert.deepEqual(TRAINING_AREAS,['upper','core','legs','stretch']);
  for(const id of TRAINING_AREAS){
    const area=AREAS[id];
    assert.ok(area.name && area.en);
    const ex=start(id==='stretch'?'stretch-area-set':id+'-set');
    let s,done;
    for(let i=0;i<8000 && ex.running;i++){
      s=ex.update(.05);
      if(s.area===id) assert.equal(s.program,'area');
      done=s.done??done;
    }
    assert.equal(done,id);
    assert.ok(area.moves.length>=4 && area.moves.length<=6);
    assert.ok(area.moves.every(m=>m.name && m.en));
    assert.ok(area.moves.reduce((n,m)=>n+moveLength(m),0)>=240);
  }
});

test('stretch training and full-body stretching remain separate choices',()=>{
  const ex=start('stretch-set');
  assert.equal(ex.routine.length,6);
  assert.ok(ex.goTo('stretch-area-set'));
  assert.equal(ex.routine,AREAS.stretch.moves);
  assert.ok(ex.goTo('stretch-set'));
  assert.notEqual(ex.routine,AREAS.stretch.moves);
});

test('half-speed cues follow the pose clock and return to normal after a cycle',()=>{
  const ex=start('squat');
  tick(ex,40);
  assert.ok(ex.coach('slow'));
  let s=tick(ex,2);
  assert.equal(s.playback.rate,.5);
  for(let i=0;i<200 && (s.preparing || s.seconds===0);i++) s=ex.update(.05);
  const move=ex.routine.find(m=>m.id===s.move);
  const p=workoutPulse(s,move);
  assert.equal(p.total,60*.5/(move.repTime/2));
  const before=s.seconds;
  s=tick(ex,4);
  assert.ok(Math.abs(s.seconds-before-.1)<1e-7);
  assert.equal(workoutPulse({...s,playback:{paused:true}},move),null);
  for(let i=0;i<160 && s.playback.rate!==1;i++) s=ex.update(.05);
  assert.equal(s.playback.rate,1);
});

test('replay restarts only the current move and preserves the area',()=>{
  const ex=start('upper-set');
  let s;
  for(let i=0;i<2000;i++){
    s=ex.update(.05);
    if(s.move===AREAS.upper.moves[1].id && s.count>2)break;
  }
  assert.equal(s.move,AREAS.upper.moves[1].id);
  assert.ok(ex.coach('repeat'));
  s=tick(ex,30);
  assert.equal(s.area,'upper');
  assert.equal(s.move,AREAS.upper.moves[1].id);
  assert.ok(s.count<=1);
  assert.ok(ex.coach('pause'));
  const time=s.seconds;
  assert.equal(tick(ex,10).seconds,time);
  assert.ok(ex.coach('pause'));
});

test('slow jog remains at 180 steps per minute',()=>{
  const ex=start('jog-set');
  tick(ex,40);
  assert.equal(ex.coach('slow'),false);
  assert.equal(ex.state.total,180);
  assert.equal(workoutPulse(ex.state,ex.routine[0]),null);
});

test('a paused stretch can be demonstrated and retains its countdown',()=>{
  const ex=start('stretch-area-set');
  tick(ex,60);
  assert.ok(ex.coach('pause'));
  assert.ok(ex.coach('slow'));
  let s=tick(ex,90);
  assert.equal(s.playback.paused,false);
  assert.equal(s.playback.rate,.5);
  const remaining=s.count;
  s=tick(ex,50);
  assert.ok(s.count<remaining);
  assert.equal(s.area,'stretch');
});
