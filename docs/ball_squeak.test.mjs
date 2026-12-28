import test from 'node:test';
import assert from 'node:assert/strict';
import {teasePlan, squeezeAt, teaseEvents} from './ball_squeak.js';
test('first and repeated throws have distinct ordered cues',()=>{
  const p=teasePlan(false,2);
  assert.deepEqual(teaseEvents(p,0,4).map(e=>e.kind),['squeak','squeak','bark','bark','bark']);
  assert.deepEqual(teaseEvents(p,0,4).filter(e=>e.kind==='bark').map(e=>e.dog),[0,0,1]);
  assert.equal(teaseEvents(teasePlan(true,1),0,2).filter(e=>e.kind==='squeak').length,1);
  assert.ok(teasePlan(true,1).duration<=1.2);
});
test('squeeze closes and releases, with two separate peaks',()=>{
  const p=teasePlan(false,2);
  assert.equal(squeezeAt(p,0),0);
  assert.ok(squeezeAt(p,.35)>.95 && squeezeAt(p,1)>.95);
  assert.equal(squeezeAt(p,.7),0);
  assert.equal(squeezeAt(p,p.duration),0);
});
test('squeak has finite bounded samples and variants differ',()=>{
  const a=renderSqueak(0,48000), b=renderSqueak(1,48000);
  assert.ok(a.length>5000 && a.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
  assert.notDeepEqual(a,b);
});

import {createDogPlay} from './dog_play.js';
import {makeDogBrain} from './dog_brain.js';
import {readFileSync} from 'node:fs';
import {quietHours,setClock} from './jrt_voice.js';
import {ballSoundAllowed} from './ball_squeak_live.js';

test('night and voice switch silence the toy without changing its timing',()=>{
  try{
    for(const [hour,on,allowed] of [[20,true,true],[21,true,false],[5,true,false],[6,true,true],[12,false,false]]){
      setClock(()=>new Date(Date.UTC(2026,11,28,hour-8)));
      assert.equal(ballSoundAllowed(on),allowed);
      assert.equal(teasePlan(false,2).peaks.length,2);
    }
  }finally{setClock();}
});
test('fetch selection, interruption and cue order survive actual game ticks',()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(model,model.furniture), game=createDogPlay();
  for(const id of ['狗-1','狗-2']){
    assert.ok(game.start(brain,null,'fetch',()=>true,id));
    for(let i=0;i<500&&game.phase!=='tease';i++){brain.update(1/60);game.tick(1/60,brain,null,true);}
    assert.equal(game.phase,'tease');
    assert.equal(game.pose(id).excitement,.75);
    assert.equal(game.pose(id==='狗-1'?'狗-2':'狗-1'),null);
    assert.ok(game.fetchSpots?.length,'the shot can be composed while the dogs approach');
    for(let i=0;i<90;i++){
      brain.update(1/60);game.tick(1/60,brain,null,true);
      assert.notEqual(brain.poses.find(p=>p.id===id).state,'stretch','the rig owns the bow');
    }
    assert.equal(game.pose(id).excitement,1);
    game.stop();
    assert.equal(game.phase,'');assert.equal(game.squeeze,0);assert.equal(game.ball(),null);
    assert.ok(!brain.isPlaying(id));
  }
});

import {createBallReturn} from './ball_return.js';
import {renderSqueak} from './ball_squeak_audio.js';
test('interrupted held balls lower over half a second; released balls become loose',()=>{
  const r=createBallReturn();
  for(const phase of ['tease','ready','throw']){
    r.begin(phase,.05,.8,.7);
    assert.equal(r.gesture.phase,phase);
    assert.equal(r.gesture.weight,.8);
    r.tick(.25);assert.ok(Math.abs(r.gesture.weight-.4)<1e-6);
    r.tick(.25);assert.equal(r.gesture,null);assert.equal(r.mode,'');
  }
  r.begin('throw',.2,.8,0);assert.equal(r.gesture.weight,.8,'the throwing arm comes down too, it does not hop');
  r.tick(.25);assert.ok(Math.abs(r.gesture.weight-.4)<1e-6);r.tick(1);
  assert.equal(r.mode,'loose');assert.equal(r.gesture,null);
});

test('the repeated invite uses one short squeeze and only selected dogs bark',()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(model,model.furniture),game=createDogPlay();
  const old=globalThis.dispatchEvent,cues=[];
  globalThis.dispatchEvent=e=>{if(e.detail?.action==='bark')cues.push(e.detail.id);};
  try{
    assert.ok(game.start(brain,null,'invite'));
    let entries=0,peaks=0,high=false,last='',durations=[],start=0;
    for(let i=0;i<1800&&game.phase;i++){
      brain.update(1/60);game.tick(1/60,brain,null,true);
      if(game.phase!==last){
        if(last==='tease')durations.push(i/60-start);
        if(game.phase==='tease'){entries++;start=i/60;high=false;}
        last=game.phase;
      }
      if(game.phase==='tease'){
        if(game.squeeze>.9&&!high){peaks++;high=true;}
        if(game.squeeze<.1)high=false;
      }
      if(game.phase==='pet')break;
    }
    assert.equal(entries,2);assert.equal(peaks,3);
    assert.ok(durations[0]>=2.7&&durations[1]<=1.22);
    assert.equal(cues.length,3);assert.ok(cues.every(id=>id===game.lead));
  }finally{globalThis.dispatchEvent=old;game.stop();}
});

test('shut out while he kneels he still gets up in his own time, and a returning arm does not turn his body',()=>{
  const play=readFileSync(new URL('./dog_play.js',import.meta.url),'utf8'),shut=play.slice(play.indexOf('if(!ok){if('),play.indexOf('else if(placing){'));
  assert.doesNotMatch(shut,/return/);
  const rig=readFileSync(new URL('./avatar_rig.js',import.meta.url),'utf8');
  assert.match(rig,/else if\(play&&!play\.ballReturning&&!stepFacing\)/);
});

test('the turn to the dogs eases off after the release, never in one frame', async () => {
  const { squeezeTurn } = await import('./owner_play.js');
  assert.equal(squeezeTurn({ phase: 'ready', weight: 1 }), 1);
  let last = 1;
  for (let age = 0; age < .7; age += 1 / 60) {
    const k = squeezeTurn({ phase: 'throw', age, weight: 1 });
    assert.ok(k <= last && last - k < .06, `${age.toFixed(2)} s: ${last.toFixed(2)} to ${k.toFixed(2)}`);
    last = k;
  }
  assert.equal(last, 0);
  assert.equal(squeezeTurn({ phase: 'pet', weight: 1 }), 0);
});
