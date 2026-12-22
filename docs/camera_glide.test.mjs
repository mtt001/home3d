import test from 'node:test';
import assert from 'node:assert/strict';
import {createGlide} from './camera_glide.js';

const v=(x,y,z)=>({x,y,z});
const dt=1/30;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const turn=(e0,t0,e1,t1)=>{
  const a=[t0.x-e0.x,t0.y-e0.y,t0.z-e0.z],b=[t1.x-e1.x,t1.y-e1.y,t1.z-e1.z];
  const dot=a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  return Math.acos(Math.min(1,dot/Math.hypot(...a)/Math.hypot(...b)))*180/Math.PI;
};
// The wanted view for frame `i`; returns what the lens shows.
function run(glide,frames,wanted,options=()=>({})){
  const out=[];
  for(let i=0;i<frames;i++){
    const {eye,target}=wanted(i);
    glide.tick(dt,eye,target,options(i));
    out.push({eye,target});
  }
  return out;
}
const steps=out=>out.slice(1).map((f,i)=>({cm:gap(out[i].eye,f.eye),deg:turn(out[i].eye,out[i].target,f.eye,f.target)}));
const behind=(x,len=300)=>({eye:v(x,200,len),target:v(x,90,0)});

test('walking, a boom that a wall shortens all at once is drawn in without a jump',()=>{
  const out=run(createGlide(),90,i=>behind(i*4,i<30?300:120));
  for(const s of steps(out))assert.ok(s.cm<25&&s.deg<8,JSON.stringify(s));
  assert.ok(Math.abs(gap(out.at(-1).eye,out.at(-1).target)-Math.hypot(110,120))<8,'and gets there');
});
test('a swing round him is limited in speed, never through him',()=>{
  const out=run(createGlide(),150,i=>i<10?behind(0):{eye:v(220,200,0),target:v(0,90,0)});
  for(const s of steps(out))assert.ok(s.cm<25&&s.deg<8,JSON.stringify(s));
  for(const f of out)assert.ok(Math.hypot(f.eye.x,f.eye.z)>150);
  assert.ok(gap(out.at(-1).eye,v(220,200,0))<8);
});
test('the viewer turning the view, and an intended cut, take effect in the same frame',()=>{
  const glide=createGlide();
  run(glide,5,()=>behind(0));
  const eye=v(-300,200,0),target=v(0,90,0);
  glide.tick(dt,eye,target,{cut:true});
  assert.deepEqual(eye,v(-300,200,0));
});
test('leaving a directed shot it holds while he gets up, then goes over in one cut',()=>{
  const shot={eye:v(0,150,-200),target:v(0,100,0)};
  const glide=createGlide();
  const out=run(glide,80,i=>i<20?{eye:v(0,150,-200),target:v(0,100,0)}:behind(0),
    i=>({weight:i<10?1:i<28?1-(i-10)/18:0}));
  for(let i=10;i<28;i++)assert.ok(gap(out[i].eye,shot.eye)<.01,'held at frame '+i);
  const jumps=steps(out).filter(s=>s.cm>25);
  assert.equal(jumps.length,1,'one clean cut: '+jumps.length);
  assert.ok(gap(out.at(-1).eye,v(0,200,300))<1);
});
test('a directed shot passes through with its own cuts',()=>{
  const glide=createGlide();
  const out=run(glide,20,i=>({eye:v(i<10?0:200,150,-200),target:v(0,100,0)}),()=>({weight:1}));
  assert.equal(out[10].eye.x,200);
});
