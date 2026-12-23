import test from 'node:test';
import assert from 'node:assert/strict';
import { createExercise, FITNESS } from './avatar_exercise.js';
import { createJogBeat } from './jog_beat.js';

function fixture(storage = {getItem:()=>null,setItem:()=>{}}) {
  const notes = [], views = [];
  let requests=0;
  const param = () => ({
    events:[], setValueAtTime(v,t){this.events.push({v,t});},
    exponentialRampToValueAtTime(v,t){this.events.push({v,t});}
  });
  const ctx = {
    currentTime:0, state:'running', destination:{},
    createGain(){return {gain:param(),connect(){return this;}};},
    createOscillator(){
      return {
        frequency:param(), connect(node){this.gain=node.gain;return node;},
        start(time){this.startAt=time;notes.push(this);},
        stop(time){this.stopAt=time??ctx.currentTime;}
      };
    }
  };
  const beat=createJogBeat({storage,unlock:()=>{requests++;return ctx;},changed:s=>views.push(s)});
  const ex=createExercise({routine:FITNESS});
  const tick=dt=>{
    ctx.currentTime+=dt;
    for (const note of notes) if (note.stopAt <= ctx.currentTime) note.onended?.();
    const s=ex.update(dt);
    beat.update(s);
    return s;
  };
  const start=()=>{
    ex.start();ex.goTo('jog-set');beat.arm();
    for (let i=0;i<7;i++) tick(.1);
  };
  return {beat,ctx,notes,ex,views,get requests(){return requests;},start,tick};
}

test('180 metronome onsets per active minute, alternating with the actual landing counter', () => {
  for (const hz of [8,30,60,120]) {
    const f=fixture();
    assert.equal(f.requests,0,'no audio before a user gesture');
    f.start();
    assert.equal(f.requests,1);
    assert.equal(f.notes.length,0,'preparation is silent');
    const start=f.ctx.currentTime;
    const strikes=[0,0];
    for(let frame=0;frame<hz*60;frame++){
      const before=f.ex.state.count;
      const s=f.tick(1/hz);
      if(before===s.count) continue;
      const side=(s.count-1)%2;
      const osc=f.notes[s.count-1];
      assert.ok(osc && Math.abs(osc.startAt-start-s.count/3)<1e-7);
      assert.equal(osc.frequency.events[0].v, side ? 980 : 1160);
      assert.ok(osc.stopAt-osc.startAt < .06);
      assert.equal(s.direction,side?'右':'左');
      if(hz>=30)assert.ok(s.pose.feet[side].u<5.2);
      strikes[side]++;
    }
    assert.equal(f.notes.length,180);
    assert.equal(f.ex.state.count,180);
    assert.deepEqual(strikes,[90,90]);
  }
});

test('mute, hidden tab, and exercise exit silence queued audio and do not catch up',()=>{
  const f=fixture(); f.start();
  f.tick(.2);
  assert.equal(f.notes.length,1);
  assert.ok(f.notes[0].startAt>f.ctx.currentTime);
  f.beat.visibility(true);
  assert.ok(f.notes[0].stopAt<f.notes[0].startAt);
  for(let i=0;i<120;i++)f.tick(.1);
  f.beat.visibility(false);
  f.tick(.02);
  assert.ok(f.notes.slice(1).every(note=>note.startAt>f.ctx.currentTime));
  const n=f.notes.length;
  f.beat.mute(true);
  for(let i=0;i<30;i++)f.tick(.1);
  assert.equal(f.notes.length,n);
  f.beat.mute(false);
  for(let i=0;i<10;i++)f.tick(.1);
  assert.ok(f.notes.length-n>=2 && f.notes.length-n<=4);
  const m=f.notes.length;
  f.ex.goTo('stretch-set');
  for(let i=0;i<30;i++)f.tick(.1);
  assert.equal(f.notes.length,m);
});

test('toggle and level persist independently; zero volume and user mute never open the context',()=>{
  const state=new Map();
  const storage={getItem:k=>state.get(k),setItem:(k,v)=>state.set(k,v)};
  const f=fixture(storage); f.start();
  f.beat.setVolume(25);
  f.tick(.2);
  assert.ok(Math.abs(f.notes[0].gain.events[1].v-.03)<1e-8);
  f.beat.toggle();
  const g=fixture(storage); g.start();
  assert.equal(g.views.at(-1).volume,25);
  assert.equal(g.requests,0);
  g.beat.toggle();g.beat.setVolume(0);
  const h=fixture(storage); h.start();
  assert.equal(h.requests,0);
  h.beat.setVolume(42); h.tick(.1); h.tick(.1);
  assert.equal(h.requests,1);
  assert.equal(h.notes.length,1);
  h.beat.release();
  for(let i=0;i<10;i++)h.tick(.1);
  assert.equal(h.notes.length,1);
});

test('denied audio or private storage keeps jogging silent and recoverable',()=>{
  const views=[];
  const beat=createJogBeat({unlock:()=>{throw Error('blocked');},changed:s=>views.push(s),
    storage:{getItem(){throw Error();},setItem(){throw Error();}}});
  beat.arm();
  assert.ok(views.at(-1).blocked);
  beat.setVolume(120);
  assert.equal(views.at(-1).volume,100);
  const f=fixture();f.start();f.ctx.state='suspended';f.tick(.2);f.tick(.2);
  assert.equal(f.notes.length,0);
  assert.ok(f.views.at(-1).blocked);
  f.ctx.state='running';
  f.tick(.1);f.tick(.1);
  assert.equal(f.notes.length,1);
  assert.equal(f.views.at(-1).blocked,false);
});

test('manual pause cancels early scheduling; resume plays the next step once and respects mute',()=>{
  const {start,tick,notes,ctx,ex,beat}=fixture();
  start();
  for(let i=0;i<60&&!notes.some(q=>q.startAt>ctx.currentTime);i++)tick(.01);
  const pending=notes.find(q=>q.startAt>ctx.currentTime);
  assert.ok(pending);
  const total=notes.length,n=ex.state.count;
  ex.coach('pause');beat.suspend();
  assert.ok(pending.stopAt<pending.startAt);
  for(let i=0;i<80;i++)tick(.1);
  assert.equal(ex.state.count,n);
  assert.equal(notes.length,total);
  ex.coach('pause');beat.arm();beat.update(ex.state);
  for(let i=0;i<60&&ex.state.count===n;i++)tick(.01);
  assert.equal(ex.state.count,n+1);
  assert.equal(notes.length,total+1);
  assert.ok(Math.abs(notes.at(-1).startAt-ctx.currentTime)<.011);
  ex.coach('pause');beat.update(ex.state);beat.mute(true);
  ex.coach('pause');beat.arm();beat.update(ex.state);
  for(let i=0;i<20;i++)tick(.1);
  assert.equal(notes.length,total+1);
});

test('a single tap arms the timed jog across the silent warm-up, including a complete final click',()=>{
  const f=fixture(), ex=createExercise({routine:FITNESS,coached:true});
  ex.start(); ex.goTo('course-1'); f.beat.arm();
  const dt=1/60;
  let finalStop;
  for(let i=0;i<438*60;i++){
    f.ctx.currentTime+=dt;
    for(const sound of f.notes.slice(-3)) if (sound.stopAt<=f.ctx.currentTime) sound.onended?.();
    const s=ex.update(dt);
    f.beat.update(s);
    if(s.course.phase===0)assert.equal(f.notes.length,0);
    if(f.notes.length===180 && !finalStop) finalStop=f.notes.at(-1).stopAt;
  }
  assert.equal(f.requests,1);
  assert.equal(f.notes.length,180);
  assert.equal(f.notes.at(-1).stopAt,finalStop);
  assert.ok(Math.abs(finalStop-f.notes.at(-1).startAt-.052)<1e-6);
  for(let i=1;i<180;i++) assert.ok(Math.abs(f.notes[i].startAt-f.notes[i-1].startAt-1/3)<1e-6);
});

test('a slow page or a hitch drops no beat and none drifts from its footfall',()=>{
  for (const dt of [i=>.25, i=>i%37?1/30:.3]) {
    const f=fixture(); f.start();
    const zero=f.ctx.currentTime-f.ex.state.seconds;
    for(let i=0;f.ex.state.seconds<60-1e-6;i++)f.tick(Math.min(dt(i),60-f.ex.state.seconds));
    const at=f.notes.map(n=>n.startAt).filter(t=>t<=zero+60+1e-6).sort((a,b)=>a-b);
    assert.equal(at.length,180);
    at.forEach((t,k)=>assert.ok(Math.abs(t-zero-(k+1)/3)<.02,'beat '+(k+1)));
  }
});
