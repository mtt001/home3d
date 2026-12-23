import assert from 'node:assert/strict';
import test from 'node:test';
import * as M from './avatar_exercise.js';

function timed(minutes) {
  const ex=M.createExercise?.({routine:M.FITNESS,coached:true});
  ex.start(); ex.update(.02);
  assert.equal(ex.goTo('course-'+minutes),true);
  return ex;
}

test('the optional run is one pass with no phantom steps, including the last landing',()=>{
  for(const [minutes,fps] of [[1,30],[3,60],[5,120]]){
    const ex=timed(minutes), moves=[], counts=[], phases=[];
    let n=0, left=Infinity;
    for(;ex.running && n<fps*1150; n++) {
      const s=ex.update(1/fps);
      if(!s.active || s.ending) continue;
      const c=s.course;
      assert.equal(s.playback.rate,1);
      if(c.phase!==phases.at(-1)){
        phases.push(c.phase);
        left=c.duration;
        assert.equal(c.duration,[360,60*minutes,300,120][c.phase]);
      }
      if(s.move!==moves.at(-1)) moves.push(s.move);
      assert.ok(c.remaining>=0 && c.remaining<=left);
      left=c.remaining;
      if (s.program==='jog' && c.steps>0 && counts.at(-1)!==c.steps) {
        counts.push(c.steps);
        assert.ok(Math.abs(s.seconds-c.steps/3)<1/fps+1e-6);
      }
    }
    assert.deepEqual(phases,[0,1,2,3]);
    assert.deepEqual(moves,[...M.WARMUP.map(m=>m.id),'jog','easeMarch',...M.STRETCH.map(m=>m.id)]);
    assert.deepEqual(counts, Array.from({length:minutes*180},(_,i)=>i+1));
    assert.deepEqual(ex.state.summary,{steps:minutes*180,skipped:0,minutes,seconds:(13+minutes)*60});
    assert.ok(!ex.running && n/fps>(minutes+13)*60 && n/fps<(minutes+13)*60+16);
    ex.start(); assert.equal(ex.update(0).summary,null);
    assert.equal(ex.routine,M.FITNESS);
  }
});

test('pause freezes progress and manual exits never claim an unperformed run',()=>{
  for (let finish=0;finish<=3;finish++){
    const ex=timed(3);
    // Half speed and replay work in a course too; the programme itself cannot be jumped.
    assert.equal(ex.coach('rate'),true);
    assert.equal(ex.coach('normal'),true);
    assert.equal(ex.coach('repeat'),true);
    assert.equal(ex.goTo('course-5'),false);
    assert.equal(ex.goTo('fitness-set'),false);
    let jog=0;
    for (let i=0;i<=finish;i++) {
      if (i) assert.equal(ex.coach('next'),true);
      for(let n=0;n<75;n++) ex.update(.08);
      assert.equal(ex.state.course.phase,i);
      if (i===1) jog=ex.state.count;
      ex.coach('pause');
      const frozen=JSON.stringify(ex.state);
      for(let n=0;n<70;n++) ex.update(.1);
      assert.equal(frozen,JSON.stringify(ex.state));
      ex.coach('pause');
    }
    if (finish===3) {
      assert.equal(ex.coach('next'),false);
      for(let n=0;n<1600 && ex.running;n++) ex.update(.1);
      assert.ok(jog>0 && jog<20);
      const {seconds,...summary}=ex.state.summary;
      assert.deepEqual(summary,{steps:jog,skipped:3,minutes:3});
      // Three partial sections of six seconds each, less preparation, plus
      // two minutes of stretching. Time spent paused must not be included.
      assert.ok(seconds>132 && seconds<138, 'demonstrated seconds '+seconds);
    } else {
      ex.coach('pause');ex.stop();
      for(let n=0;n<100;n++) ex.update(.1);
      assert.equal(ex.running,false);
      assert.equal(ex.state.summary,null);
    }
  }
});

test('the easing march slows progressively, alternates support, and starts and ends grounded',()=>{
  const ex=timed(1);
  ex.coach('next'); ex.coach('next');
  const move=ex.routine[0], pose=M.makePose?.(), peaks=[0,0,0], lift=[0,0,0];
  let last=-1;
  for(let f=0;f<=300*30;f++){
    M.movePose?.(pose,move,f/30);
    const h=pose.feet.map(p=>p.u-M.DIMS.ankle-(M.footU?.(p.toe)-M.footU?.(0)));
    assert.ok(Math.abs(Math.min(...h))<1e-6);
    const group=Math.min(2,Math.floor(f/3000));
    if(!f||f===9000) assert.ok(Math.max(...h)<.0001);
    const foot=h.findIndex(v=>v>1);
    if (foot>=0 && last!==foot) {peaks[group]++;last=foot;}
    lift[group]=Math.max(lift[group],...h);
  }
  assert.equal(peaks.reduce((a,b)=>a+b),450);
  assert.ok(peaks[0]>peaks[1]+20 && peaks[1]>peaks[2]+20);
  assert.ok(lift[0]>lift[1] && lift[1]>lift[2]);
});

test('a late render still shows the last landing once before the march',()=>{
  const ex=timed(1);
  ex.coach('next');
  while (ex.state.move!=='jog'||ex.state.seconds<59.8) ex.update(.08);
  const last=ex.update(.31);
  assert.equal(last.move,'jog');
  assert.equal(last.count,180);
  assert.equal(last.seconds,60);
  const next=ex.update(1/60);
  assert.equal(next.move,'easeMarch');
  assert.equal(next.course.steps,180);
  assert.equal(next.course.remaining,300);
});

test('manual exercise loops remain free and the timed sequence does not take over custom players',()=>{
  for (const cfg of [{routine:M.FITNESS}, {coached:true,routine:[M.WARMUP[0]]}]){
    const ex=M.createExercise?.(cfg);ex.start();
    assert.ok(!ex.goTo('course-1'));
    assert.equal(ex.routine,cfg.routine);
  }
  const ex=timed(1);
  ex.reset();ex.start();
  assert.ok(ex.goTo('jog-set'));
  for(let i=0;i<7210;i++)ex.update(1/60);
  assert.ok(ex.state.move==='jog' && ex.state.count>350 && !ex.state.course);
});
