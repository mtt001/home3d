import test from 'node:test';
import assert from 'node:assert/strict';
import {createGaitFeed,STRIDE_CM} from './journey_gait.js';
import {aspectRun,ASPECTS} from './journey_aspects.test.mjs';

const DT=1/30;
const cycles=f=>f.phase/(Math.PI*2);

test('gait feed: feet advance one cycle per stride of the dog\'s own ground travel', () => {
  const g=createGaitFeed();let x=0,t=0;g.step([0,0,0],t);let f;
  for(let i=0;i<60;i++){x+=50*DT;t+=DT;f=g.step([x,0,0],t);}
  assert.ok(Math.abs(cycles(f)-x/STRIDE_CM)<.01,`${cycles(f)} vs ${x/STRIDE_CM}`);
  assert.ok(f.moving&&Math.abs(f.speed-50)<6);
});
test('gait feed: a dog that stands still does not step, even while the owner walks on', () => {
  const g=createGaitFeed();let t=0,f;g.step([10,0,10],0);
  for(let i=0;i<30;i++){t+=DT;f=g.step([10,0,10],t);}
  assert.equal(f.moving,false);assert.equal(f.phase,0);
});
test('gait feed: a stage cut or seek is not walking', () => {
  const g=createGaitFeed();g.step([0,0,0],0);g.step([5,0,0],DT);const before=g.step([10,0,0],2*DT).phase;
  const cut=g.step([900,0,0],3*DT);
  assert.equal(cut.phase,before);assert.equal(cut.moving,false);
  const back=g.step([0,0,0],-5);assert.equal(back.moving,false);
});
test('gait feed: a catch-up burst never asks for more than the rig can follow per frame', () => {
  const g=createGaitFeed();g.step([0,0,0],0);let x=0,t=0;
  for(let i=0;i<30;i++){x+=300*DT;t+=DT;assert.ok(g.step([x,0,0],t).step<=2.8+1e-9);}
});

test('gait feed: at 20x playback (story dt 0.33 s or 2 s per frame) walking still advances the phase, capped for display', () => {
  for(const frame of [1/60,.1]){
    const dt=frame*20,g=createGaitFeed();let x=0,t=0,f;g.step([0,0,0],t);let moved=0;
    for(let i=0;i<40;i++){x+=135*dt;t+=dt;f=g.step([x,0,0],t);assert.ok(f.moving,'moving at '+frame);assert.ok(f.step>0&&f.step<=2.8+1e-9);moved+=f.step;}
    assert.ok(moved>40);
  }
});
test('gait feed: a seek flagged by the player does not count, even when the hop is small', () => {
  const g=createGaitFeed();g.step([0,0,0],0);const a=g.step([4,0,0],.05).phase;
  const s=g.step([8,0,0],.1,true);assert.equal(s.phase,a);assert.equal(s.moving,false);
});

test('gait feed: a moving dog\'s heading is its own ground velocity, null while it stands', () => {
  const g=createGaitFeed();let t=0,x=0,z=0,f;g.step([0,0,0],0);
  for(let i=0;i<40;i++){t+=DT;x+=60*DT*Math.cos(.7);z+=60*DT*Math.sin(.7);f=g.step([x,0,z],t);}
  assert.ok(Math.abs(f.heading-.7)<.02,String(f.heading));
  for(let i=0;i<40;i++){t+=DT;f=g.step([x,0,z],t);}
  assert.equal(f.heading,null);
});

for(const access of ['lift','stairs']){
  test(`${access}: in every indoor stage the feet match the ground speed in at least 90% of moving frames, out and back`, () => {
    const tr=[];aspectRun(access,ASPECTS[0],{trace:tr});
    const feeds=[createGaitFeed(),createGaitFeed()],rows=new Map();let back=false;
    tr.forEach((b,i)=>{
      const a=tr[i-1];if(b.label==='回程')back=true;
      const key=(back?'back ':'out ')+b.label+' '+b.type;const r=rows.get(key)??{moving:0,slip:0};rows.set(key,r);
      for(let d=0;d<2;d++){
        const f=feeds[d].step(b.dogs[d],b.t);
        if(!a||b.t-a.t>.5)continue;
        const v=Math.hypot(b.dogs[d][0]-a.dogs[d][0],b.dogs[d][2]-a.dogs[d][2])/DT;
        if(v<6)continue;r.moving++;
        const q=v/Math.max(f.step/(Math.PI*2)*STRIDE_CM*f.rate/DT,1e-6);
        if(!f.moving||q<.75||q>1.3)r.slip++;
      }
    });
    for(const [key,r] of rows)if(r.moving>=30)assert.ok(r.slip/r.moving<=.1,`${key}: ${r.slip}/${r.moving}`);
  });
}

test('gait feed: at 5x and 20x playback the leg cadence is capped at the 2x rate (no blur); 1x keeps the real stride', () => {
  const hz=playback=>{
    const g=createGaitFeed(),frame=1/60;let x=0,t=0,f;g.step([0,0,0],t,false,playback);
    for(let i=0;i<120;i++){x+=135*frame*playback;t+=frame*playback;f=g.step([x,0,0],t,false,playback);}
    return {hz:cycles(f)/2,stride:f.stride};   // 120 frames = 2 real seconds
  };
  const one=hz(1),two=hz(2),five=hz(5),twenty=hz(20);
  assert.equal(one.stride,STRIDE_CM);
  assert.ok(Math.abs(one.hz-135/STRIDE_CM)<.2,`1x ${one.hz}`);
  assert.ok(five.hz<=two.hz*1.02&&twenty.hz<=two.hz*1.02,`2x ${two.hz} 5x ${five.hz} 20x ${twenty.hz}`);
  assert.ok(five.hz<8.5,`5x legs cycle at ${five.hz.toFixed(1)} Hz`);
  assert.equal(five.stride,STRIDE_CM*2.5);
});
