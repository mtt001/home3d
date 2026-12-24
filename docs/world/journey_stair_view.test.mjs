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
const kind=v=>!v?'walk':v.cutZ!=null?'side':v.clearDoor?'lobby':'landing';
const unit=v=>{const d=v.target.map((n,k)=>n-v.camera[k]),l=Math.hypot(...d);return d.map(n=>n/l);};
// Share of the picture height a 170 cm man at `p` takes through view `v`.
const share=(v,p)=>{const f=unit(v),d=[p[0],p[1]+85,p[2]].reduce((a,n,k)=>a+(n-v.camera[k])*f[k],0);return 170/(2*d*Math.tan(v.fov*Math.PI/360));};
test('stairs: a still landing view, a still side view and the lobby view, two cuts between them each way',()=>{
  const seen=[];let frames=0,worst=0,turn=0,small=1;
  walk('stairs',({j,s,prev})=>{
    const v=stairSectionView(j,s),k=kind(v);
    if(s.type==='stairs')assert.ok(v,'the stairs are watched by a section view');
    if(seen.at(-1)!==k)seen.push(k);
    if(!v)return;
    frames++;
    if(k==='side'){
      assert.equal(v.camera[0],v.target[0]);          // looking straight north, so the lens never yaws
      assert.ok(v.camera[2]>v.cutZ&&v.cutZ>s.position[2],'he is beyond the cut');
    }else small=Math.min(small,share(v,s.position));
    if(prev?.view&&kind(prev.view)===k&&Math.abs(s.time-prev.s.time-DT)<1e-6){
      worst=Math.max(worst,Math.hypot(...v.camera.map((n,i)=>n-prev.view.camera[i]))/DT);
      const dot=unit(v).reduce((a,n,i)=>a+n*unit(prev.view)[i],0);
      turn=Math.max(turn,Math.acos(Math.min(1,dot))*180/Math.PI/DT);
    }
  });
  assert.deepEqual(seen,['walk','landing','side','lobby','walk','lobby','side','landing','walk']);
  assert.ok(frames>1000);
  assert.ok(worst<300,`the view slides at ${worst.toFixed(0)} cm/s`);
  assert.ok(turn<150,`the view turns at ${turn.toFixed(0)} deg/s`);
  assert.ok(small>=.3,`off the flights he is only ${(100*small).toFixed(0)}% of the picture height`);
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

test('cut to the lobby before the slab covers the cap at the last landing',()=>{
  const j=make('stairs');
  // By place on the flights (86% to 88% of their length), whatever pace he takes them at.
  const flights=j.segments.find(v=>v.type==='stairs');
  for(let part=.861;part<.877;part+=.0015){
    const s=j.seek(flights.start+part*flights.duration),view=stairSectionView(j,s);
    assert.equal(kind(view),'lobby');
    assert.ok(view.nearCm>240 && view.nearCm<s.position[0]-view.camera[0]-20);
  }
});
