import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFormView } from './fpv_workout.js';
import { followPose, wallFraction } from './fpv_orbit.js';
import { FITNESS, STRETCH, MOBILITY, movePose, makePose } from './avatar_exercise.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const walls=[...model.walls,...model.openings.filter(o=>['pier','tvwall','window'].includes(o.type))];
const point={x:720,y:320},yaw=Math.PI;
const clip=(o,x,z,soft)=>wallFraction(walls,o,x,z,soft);
const orbit={yaw:0,pitch:0,scale:1};
const baseline=followPose({point,yaw,walls,orbit});
function frameFor(view, move='pushup', opts={}) {
  const item=[...FITNESS,...STRETCH,...MOBILITY].find(m=>m.id===move);
  const pose=movePose(makePose(),item,opts.time??0);
  return view.frame(baseline,{state:{active:true,move,pose},dt:1/60,point,yaw,clip,aspect:4/3,orbit,...opts});
}
const planar=v=>Math.hypot(v.dx-v.targetX,v.dz-v.targetZ);
const gap=(a,b)=>Math.hypot(a.dx-b.dx,a.dz-b.dz,a.y-b.y);
const supportPlane=v=>({x:point.x+v.targetX,y:point.y+v.targetZ});

test('fitness camera only changes exercise framing, leaves orbit input alone and exits without a jump',()=>{
  const view=createFormView();
  assert.equal(frameFor(view,'squat',{state:{active:false}}),baseline);
  let prev=baseline, worst=0;
  for(const move of ['squat','pushup','jacks','hinge','lunge','plank','sideReach','off']){
    for(let i=0;i<240;i++){
      const f=move==='off'?frameFor(view,'plank',{state:{active:false}}):frameFor(view,move);
      worst=Math.max(worst,gap(f,prev));prev=f;
      const o=supportPlane(f),clear=clip(o,f.dx-f.targetX,f.dz-f.targetZ);
      assert.ok(clear>.999,'crossed a wall going to '+move);
      assert.ok(f.y<260);
    }
  }
  assert.equal(prev,baseline);
  assert.deepEqual(orbit,{yaw:0,pitch:0,scale:1});
  assert.ok(worst<22,'largest 60Hz movement '+worst);
});

test('plank and push-up center on the entire mat, do not bob to the reps; taps can choose the profile or front',()=>{
  const view=createFormView();
  let v;
  for(let i=0;i<240;i++) v=frameFor(view,'plank');
  assert.ok(v.targetZ>75&&v.targetZ<82);
  assert.ok(v.targetY<41&&v.y>75);
  assert.ok(Math.abs(v.dx)>140&&Math.abs(v.dz-v.targetZ)<21,'full side profile '+JSON.stringify(v));
  const bottom=frameFor(view,'pushup',{time:1.4});
  assert.ok(gap(v,bottom)<.1);
  view.setMode('side');
  for(let i=0;i<200;i++)v=frameFor(view);
  assert.ok(Math.abs(v.dz-v.targetZ)<1);
  view.setMode('front');
  for(let i=0;i<235;i++)v=frameFor(view);
  assert.ok(Math.abs(v.dx)<1 && v.dz>v.targetZ);
  const zoomed=frameFor(view,'plank',{orbit:{yaw:.3,pitch:0,scale:2.2}});
  assert.ok(planar(zoomed)<planar(v)&&Math.abs(zoomed.dx)>10);
  view.setMode('follow');
  for(let i=0;i<100;i++)v=frameFor(view);
  assert.equal(v,baseline);
});

test('the demonstration chooses the open side and is reproducible with reduced motion enabled',()=>{
  const view=createFormView();
  const margin=(p,dx)=>dx < 0 ? .14 : 1;
  const p=frameFor(view,'pushup',{clip:margin,still:true});
  assert.ok(p.dx>150);
  assert.deepEqual(frameFor(view,'pushup',{clip:margin,still:true}),p);
  assert.equal(frameFor(view,'pushup',{still:true,state:{active:false}}),baseline);
});

test('moving past a door jamb shortens the orbit gradually on both sides of the living room',()=>{
  for(const [x,y,angle] of [[671.21,330.21,Math.PI/2],[815,327,Math.PI-.37],[715,292,Math.PI+.35]]) {
    const spot={x,y};
    const follow=followPose({point:spot,yaw:angle,walls,orbit});
    const lens=createFormView();
    let last=follow;
    for(let k=0;k<460;k++) {
      const move=k<180?'squat':'pushup', item=FITNESS.find(f=>f.id===move);
      const state={move,active:k<340,pose:movePose(makePose(),item,.4)};
      const v=lens.frame(follow,{state,dt:1/60,point:spot,yaw:angle,orbit,clip});
      const clear=clip({x:x+v.targetX,y:y+v.targetZ},v.dx-v.targetX,v.dz-v.targetZ);
      assert.ok(clear>.999);
      assert.ok(gap(v,last)<19,'jamb discontinuity '+gap(v,last)+' cm frame '+k);
      last=v;
    }
    assert.equal(last,follow);
  }
});

test('a nearly opposite front camera keeps its turn direction while the normal follow view is self-adjusting',()=>{
  const lens=createFormView();
  lens.setMode('front');
  let last;
  for(let k=0;k<400;k++){
    const az=Math.PI+.04*Math.sin(k*.13);
    const follow={...baseline,dx:225*Math.sin(az),dz:225*Math.cos(az)};
    const v=lens.frame(follow,{point,yaw,orbit,clip:()=>1,dt:1/60,state:{
      active:k<260,pose:movePose(makePose(),FITNESS[0],0),move:'squat'}});
    if(last)assert.ok(gap(last,v)<17,'rapid orbit change at frame '+k);
    last=v;
  }
});

test('frontal hip stretch gives both advancing shoes clearance above the short landscape dock',()=>{
  const view=createFormView();
  view.setMode('front');
  const opts={clip:()=>1,aspect:844/390};
  for(let i=0;i<250;i++)frameFor(view,'upperBack',opts);
  // Project the front of the sole on a 390 px high, 73 degree vertical field.
  // The bottom toolbar occupies the last 68 px in this landscape layout.
  let lowest=0;
  for(let i=0;i<32*60;i+=1){
    const v=frameFor(view,'hipFront',{...opts,time:i/60});
    const pose=movePose(makePose(),MOBILITY[3],i/60);
    const toe=Math.max(...pose.feet.map(f=>f.f))+19;
    const angle=Math.atan2(v.y,v.dz-toe)-Math.atan2(v.y-v.targetY,v.dz-v.targetZ);
    lowest=Math.max(lowest,195*(1+Math.tan(angle)/Math.tan(73*Math.PI/360)));
  }
  assert.ok(lowest<322,'toe at '+lowest+' pixels');
  view.reset();
  assert.equal(view.frame(baseline,{state:null}),baseline);
});

test('where furniture stands on the way round, the demonstration view is cut to; else it swings at chest height',()=>{
  const boxed={clip:()=>1,origin:{x:point.x,z:point.y},boxes:()=>[{min:{x:-1e4,y:0,z:-1e4},max:{x:1e4,y:300,z:1e4}}]};
  const view=createFormView();
  const first=frameFor(view,'squat',boxed);
  assert.equal(view.cut,true);
  const next=frameFor(view,'squat',boxed);
  assert.equal(view.cut,false);
  assert.ok(gap(first,next)<6,'already there: '+gap(first,next));
  const open=createFormView(),wide={clip:()=>1,origin:{x:point.x,z:point.y},boxes:()=>[]};
  for(let i=0;i<300;i++){const f=frameFor(open,'squat',wide);assert.equal(open.cut,false);assert.ok(f.y<=Math.max(baseline.y,150)+.5,'above chest height on the way: '+f.y);}
});
