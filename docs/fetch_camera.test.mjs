import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDogPlay} from './dog_play.js';
import {makeDogBrain} from './dog_brain.js';
import {createOperator} from './life_camera.js';
import {createFetchCamera} from './fetch_camera.js';

const dt=1/30,tan=Math.tan(73*Math.PI/360),aspect=4/3;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const unit=a=>{const n=Math.hypot(a.x,a.y,a.z);return {x:a.x/n,y:a.y/n,z:a.z/n};};
const clone=v=>({eye:{...v.eye},aim:{...v.aim}});
const turn=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(unit(sub(a.aim,a.eye)),unit(sub(b.aim,b.eye))))))*180/Math.PI;
function inFrame(view,p){
  const f=unit(sub(view.aim,view.eye)),r=unit(cross(f,{x:0,y:1,z:0})),u=cross(r,f);
  const d=sub(p,view.eye),depth=dot(d,f);
  return depth>0&&Math.abs(dot(d,r))<=depth*tan*aspect&&Math.abs(dot(d,u))<=depth*tan;
}
// Replay the f9ddb71f quarter-second selection with its forced cut. This
// switch is only for demonstrating the regression against that behavior.
const legacy=process.env.FETCH_CAMERA_LEGACY==='1';
for(const selected of ['', '狗-1','狗-2'])for(const yaw of [-Math.PI/2,-Math.PI/4,0]){
  test('one continuous fetch take '+(selected||'both')+' yaw '+yaw,()=>{
    const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const brain=makeDogBrain(model,model.furniture),game=createDogPlay();
    const owner={x:840,y:340,yaw},cx=720,cy=200;
    const op=createOperator({boxes:()=>[]}),camera=createFetchCamera();
    assert.ok(game.start(brain,owner,'fetch',()=>true,selected));
    const fx=Math.sin(yaw),fz=-Math.cos(yaw);
    let setup=null,view={eye:{x:owner.x-cx-fx*220+fz*80,y:180,z:owner.y-cy-fz*220-fx*80},
      aim:{x:owner.x-cx+fx*25,y:110,z:owner.y-cy+fz*25}},last=null,lastStage=null,throwAge=Infinity,phase='',frames=0;
    let maxStep=0,maxTurn=0,missHead=0,missDog=0,cuts=0;const misses={};
    for(let i=0;i<1200;i++){
      brain.update(dt);game.tick(dt,brain,owner,true);
      if(!game.phase)break;
      if(game.phase==='throw'&&phase!=='throw')throwAge=0;else throwAge+=dt;
      phase=game.phase;
      const dogs=game.participants;
      if(!setup){
        setup=op.fetchShot({x:owner.x-cx,z:owner.y-cy,yaw,dogs:game.fetchSpots??dogs,eye:view.eye,cx,cy,tan,aspect});
        assert.ok(setup);if(legacy)view=clone(setup);
      }
      if(legacy){
        const stage=throwAge<2?Math.floor(throwAge/.25)+1:phase==='come'?-1:0;
        if(stage!==lastStage){
          const shot=op.fetchShot({x:owner.x-cx,z:owner.y-cy,yaw,dogs,cx,cy,tan,aspect});
          if(shot){view=clone(shot);cuts++;}
          lastStage=stage;
        }
      }else {
        assert.ok(camera.update(dt,{dogs:game.fetchSpots??dogs,liveDogs:dogs},op,
          {x:owner.x-cx,z:owner.y-cy},yaw,cx,cy,view.eye,view.aim,view.eye,view.aim,tan,aspect));
      }
      if(last){
        maxStep=Math.max(maxStep,Math.hypot(view.eye.x-last.eye.x,view.eye.y-last.eye.y,view.eye.z-last.eye.z));
        maxTurn=Math.max(maxTurn,turn(last,view));
      }
      const head={x:owner.x-cx,y:172,z:owner.y-cy};
      const nearest=Math.min(...dogs.map(d=>Math.hypot(d.x-owner.x,d.y-owner.y)));
      if(phase!=='come'&&nearest<=150&&!inFrame(view,head))missHead++;
      for(const d of phase==='come'?[]:dogs){
        const hx=Math.cos(d.heading||0),hz=Math.sin(d.heading||0);
        for(const [along,y] of [[0,3],[0,20],[27,32],[-27,29]]){
          if(!inFrame(view,{x:d.x-cx+hx*along,y:(d.elevation||0)+y,z:d.y-cy+hz*along})){missDog++;misses[phase]=(misses[phase]||0)+1;}
        }
      }
      last=clone(view);frames++;
      if(phase==='pet'||phase==='lift')break;
    }
    game.stop();
    const metrics={frames,maxStep,maxTurn,missHead,missDog,cuts,misses};
    if(process.env.FETCH_CAMERA_METRICS)console.log(selected||'both',yaw,JSON.stringify(metrics));
    assert.ok(frames>100,JSON.stringify(metrics));
    assert.ok(maxStep<=4.00001&&maxTurn<=1.50001&&!missHead&&!missDog,JSON.stringify(metrics));
  });
}

test('once he has turned his back for the squeeze, the view is chosen again, once',()=>{
  const film=createFetchCamera(),front={eye:{x:0,y:110,z:-250},aim:{x:0,y:80,z:0}},other={eye:{x:0,y:110,z:250},aim:{x:0,y:80,z:0}};
  let asked=0;
  const op={fetchSpace(){},fetchClear:()=>true,fetchVisible:()=>true,fetchShot:n=>{asked++;return Math.cos(n.yaw)>0?front:other;}};
  const eye={x:0,y:110,z:-250},aim={x:0,y:80,z:0},dogs=[{x:40,y:-60},{x:-40,y:-60}];
  const step=(yaw,phase)=>film.update(1/60,{dogs},op,{x:0,z:0},yaw,0,0,eye,aim,eye,aim,.45,1.33,phase);
  for(let i=0;i<60;i++)step(0,'call');
  assert.equal(asked,1);
  for(let i=0;i<60;i++)step(Math.PI,'tease');
  assert.equal(asked,2);assert.ok(eye.z>0,'the lens stands before him');
  for(let i=0;i<60;i++)step(Math.PI,'ready');
  assert.equal(asked,2);
});

test('the squeeze view follows his face, not his body, and never cuts to less of it',()=>{
  // His body is side-on to the lens; his head is turned to the dog.
  const run=(dog,next)=>{
    const film=createFetchCamera(),front={eye:{x:0,y:110,z:-250},aim:{x:0,y:80,z:0}};let asked=0;
    const op={fetchSpace(){},fetchClear:()=>true,fetchVisible:()=>true,fetchShot:()=>asked++?next:front};
    const eye={x:0,y:110,z:-250},aim={x:0,y:80,z:0},dogs=[dog];
    const step=phase=>film.update(1/60,{dogs},op,{x:0,z:0},Math.PI/2,0,0,eye,aim,eye,aim,.45,1.33,phase,{x:dog.x,z:dog.y});
    for(let i=0;i<60;i++)step('call');
    for(let i=0;i<60;i++)step('tease');
    return {asked,eye};
  };
  const behind={eye:{x:0,y:110,z:250},aim:{x:0,y:80,z:0}};
  const seen=run({x:60,y:-100},behind);
  assert.equal(seen.asked,1,'his face is already in view');assert.ok(seen.eye.z<0);
  const better=run({x:60,y:100},behind);
  assert.equal(better.asked,2);assert.ok(better.eye.z>0,'he has turned away: the lens goes round');
  const worse=run({x:60,y:100},{eye:{x:-20,y:110,z:-250},aim:{x:0,y:80,z:0}});
  assert.equal(worse.asked,2);assert.ok(worse.eye.x>-1,'a view that shows no more of him is not worth a cut');
});

test('before he has lifted the ball, his face is judged by the lead dog, wherever it stands in the list',()=>{
  const film=createFetchCamera(),front={eye:{x:0,y:110,z:-250},aim:{x:0,y:80,z:0}};let asked=0;
  const op={fetchSpace(){},fetchClear:()=>true,fetchVisible:()=>true,fetchShot:()=>{asked++;return front;}};
  const eye={x:0,y:110,z:-250},aim={x:0,y:80,z:0},dogs=[{id:'b',x:60,y:120},{id:'a',x:60,y:-100}];
  const step=phase=>film.update(1/60,{dogs,lead:'a'},op,{x:0,z:0},Math.PI/2,0,0,eye,aim,eye,aim,.45,1.33,phase);
  for(let i=0;i<60;i++)step('call');
  for(let i=0;i<60;i++)step('tease');
  assert.equal(asked,1);
});
