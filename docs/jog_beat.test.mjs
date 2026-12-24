import test from 'node:test';
import assert from 'node:assert/strict';
import { createExercise, FITNESS } from './avatar_exercise.js';
import { createJogBeat } from './jog_beat.js';
import { dirname } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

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

test('measured rig landings, scheduled sound, and displayed count stay aligned through uneven frames, pause, and a hidden gap', {skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)}, async t => {
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE,avatar,feet}=await load();
  const f=fixture();
  const pos=bone=>bone.getWorldPosition(new THREE.Vector3());
  const runMinute=(nextDt,interrupt)=>{
    f.ex.reset();f.beat.release();
    f.start();
    const countFrames=[];
    const sound0=f.notes.length;
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,exercise:f.ex.state});avatar.root.updateMatrixWorld(true);
    const air=[false,false], landings=[];
    let prevY=feet.map(foot=>pos(foot).y), elapsed=0, frame=0, interrupted=false;
    while(elapsed<60-1e-9){
      if(interrupt&&!interrupted&&elapsed>=30){
        interrupted=true;
        const count=f.ex.state.count, n=f.notes.length;
        if(interrupt==='pause'){
          f.ex.coach('pause');
          for(let i=0;i<500;i++)f.tick(.01);
          assert.equal(f.ex.state.count,count);
          assert.equal(f.notes.length,n);
          f.ex.coach('pause');f.beat.arm();f.beat.update(f.ex.state);
        } else {
          f.beat.visibility(true);
          for(let i=0;i<3000;i++){
            f.ctx.currentTime+=.01;
            const s=f.ex.update(0);f.beat.update(s);
          }
          assert.equal(f.ex.state.count,count);
          f.beat.visibility(false);f.beat.update(f.ex.state);
        }
      }
      const dt=Math.min(nextDt(frame++),60-elapsed);
      const before=f.ex.state.count, s=f.tick(dt); elapsed+=dt;
      avatar.update({x:0,z:0,yaw:0,visible:true,dt,exercise:s});avatar.root.updateMatrixWorld(true);
      const nowY=feet.map(foot=>pos(foot).y);
      for(let k=0;k<2;k++){
        // Ankle rest height is 4.75 cm; detect descent into the last 1.5 mm.
        if(nowY[k]>6)air[k]=true;
        if(air[k]&&nowY[k]<4.9){
          air[k]=false;
          const u=(prevY[k]-4.9)/(prevY[k]-nowY[k]);
          landings.push(f.ctx.currentTime-dt+Math.max(0,Math.min(1,u))*dt);
        }
      }
      if(s.count!==before){
        assert.ok(s.label.includes(s.count+' 步'));
        countFrames.push([f.ctx.currentTime-dt,f.ctx.currentTime]);
      }
      prevY=nowY;
      assert.ok(s.count>=before && s.count-before<=1,`displayed count ${before} -> ${s.count}`);
    }
    const end=f.ctx.currentTime;
    const sounds=f.notes.slice(sound0).filter(note=>note.stopAt>=note.startAt&&note.startAt<=end+1e-6).map(note=>note.startAt);
    // A rendered count can change only on a frame. Its first new frame must
    // contain the corresponding onset, even after the audio clock jumped.
    assert.equal(countFrames.length,180);
    countFrames.forEach(([from,to],i)=>{
      assert.ok(sounds[i]>=from-1e-6&&sounds[i]<=to+1e-6,
        'step '+(i+1)+' outside counter frame '+[from,to]+' at '+sounds[i]);
    });
    const drift=landings.map((at,i)=>Math.abs(at-sounds[i]));
    return {landings:landings.length,sounds:sounds.length,count:f.ex.state.count,maxDriftMs:Math.max(0,...drift)*1000};
  };
  const regular=runMinute(()=>1/60,null);
  const uneven=runMinute(i=>[.011,.024,.016,.029,.02][i%5],null);
  const paused=runMinute(()=>1/60,'pause');
  const hidden=runMinute(()=>1/60,'hidden');
  const metrics={regular,uneven,paused,hidden};
  t.diagnostic(JSON.stringify(metrics));
  for(const [name,result] of Object.entries(metrics)){
    assert.equal(result.landings,180,`${name} measured footfalls`);
    assert.equal(result.sounds,180,`${name} Web Audio events`);
    assert.equal(result.count,180,`${name} displayed step counter`);
    assert.ok(result.maxDriftMs<20,`${name} maximum sound-to-footfall drift ${result.maxDriftMs.toFixed(2)} ms`);
  }
  if(process.env.JOG180_METRICS_FILE){
    const path=process.env.JOG180_METRICS_FILE;
    mkdirSync(dirname(path),{recursive:true});
    writeFileSync(path,JSON.stringify({captured:new Date().toISOString(),metrics},null,2)+'\n');
  }
});

test('stretch starts silent and its toggle leaves the other programmes alone',()=>{
  for(const initial of [true,false]){
    let view;
    const beat=createJogBeat({changed:v=>view=v,storage:{getItem:()=>initial?'1':'0',
      setItem:()=>assert.fail('stretch should not persist')}});
    beat.setStretch(true);
    assert.equal(view.enabled,false);
    beat.toggle();
    beat.setStretch(true);
    assert.equal(view.enabled,true);
    beat.setStretch(false);
    assert.equal(view.enabled,initial);
  }
});
