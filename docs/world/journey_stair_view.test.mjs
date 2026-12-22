import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {stairSectionView} from './journey_stairs.js';
import {createIndoorDogs} from './journey_indoor.js';

const make=access=>createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
const DT=1/30;
// The indoor stretch of the walk out, and of the walk home.
function walk(access,visit){
  const j=make(access),out=j.segments.find(s=>s.type==='outdoor-route');
  for(const [from,to] of [[0,out.start],[out.start+out.duration,j.total]]){
    const placer=createIndoorDogs();let prev=null;
    for(let t=from;t<to;t+=DT){
      const s=j.seek(t),dogs=placer.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
      visit({j,s,dogs,prev});prev={s,dogs:dogs.map(d=>[...d.position]),view:stairSectionView(j,s)};
    }
  }
}
test('stairs: a still side view that never turns, with one cut in and one out each way',()=>{
  let cuts=0,frames=0,worst=0;
  walk('stairs',({j,s,prev})=>{
    const v=stairSectionView(j,s);
    if(s.type==='stairs')assert.ok(v,'the stairs are watched by the side view');
    if(prev&&!!v!==!!prev.view)cuts++;
    if(!v)return;
    frames++;
    assert.equal(v.camera[0],v.target[0]);          // looking straight north, so the lens never yaws
    assert.ok(v.camera[2]>v.cutZ&&v.cutZ>s.position[2],'he is beyond the cut');
    if(prev?.view&&Math.abs(s.time-prev.s.time-DT)<1e-6){
      worst=Math.max(worst,Math.hypot(...v.camera.map((n,k)=>n-prev.view.camera[k]))/DT);
    }
  });
  assert.equal(cuts,4);assert.ok(frames>1000);
  assert.ok(worst<300,`the view slides at ${worst.toFixed(0)} cm/s`);
});
test('stairs: the lift walk has no stair view',()=>{
  walk('lift',({j,s})=>assert.equal(stairSectionView(j,s),null));
});
test('stairs: indoors the dogs never go faster than a trot, and stay near him',()=>{
  let fast=0,far=0;
  walk('stairs',({s,dogs,prev})=>{
    if(!prev)return;
    dogs.forEach((d,i)=>{
      fast=Math.max(fast,Math.hypot(...d.position.map((n,k)=>n-prev.dogs[i][k]))/DT);
      far=Math.max(far,Math.hypot(d.position[0]-s.position[0],d.position[2]-s.position[2]));
    });
  });
  assert.ok(fast<=221,`dog speed ${fast.toFixed(0)} cm/s`);
  assert.ok(far<200,`leash length ${far.toFixed(0)} cm`);
});
