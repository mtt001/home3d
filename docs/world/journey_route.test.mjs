import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareJourneyRoutes,createJourneyGround,journeyCoordinates,withSidewalkPath} from './journey_route.js';
import {createJourney} from './journey.js';
import {createTransform,homeFootprint} from './world.js';

test('all three walk3d routes have finite repaired paths and measured lengths',()=>{
  const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const routes=prepareJourneyRoutes(world);
  assert.equal(routes.length,3);
  for(const r of routes){
    assert.ok(r.p.length>2&&r.p.every(p=>p.every(Number.isFinite)));
    assert.ok(r.total>3000);
    assert.ok(Math.hypot(r.p[0][0]-r.p.at(-1)[0],r.p[0][1]-r.p.at(-1)[1])<2);
  }
});
test('journey follows bridge deck elevation',()=>{
  const ground=createJourneyGround({roads:[{n:'錦帶橋',br:true,w:3,p:[[0,0],[10,0]]}]},()=>2);
  assert.equal(ground(5,0),7.34);
  assert.equal(ground(5,8),2.125);
});
test('journey plan coordinates are centered only once',()=>{
  const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
  const w=read('../walk3d/world.json'),m=read('../model.json');
  const tr=createTransform(homeFootprint(w),w.grid,m.buildingCore.lobby.grade);
  const coords=journeyCoordinates(tr,703,451),p=[-527,18,-673];
  const plan=coords.toScene(...p);
  [plan[0]-703,plan[1],plan[2]-451].forEach((v,i)=>assert.ok(Math.abs(v-tr.worldToScene(...p,703,451)[i])<1e-8));
  coords.toWorld(...plan).forEach((v,i)=>assert.ok(Math.abs(v-p[i])<1e-8));
});
test('shared sidewalk paths supply the route and surface elevations',()=>{
  const original={p:[[0,0],[1,0]],total:1};
  const route=withSidewalkPath(original,2,{sidewalkPath:i=>{
    assert.equal(i,2);return [[0,3,0],[10,3,0],[0,3,0]];
  }});
  assert.equal(route.total,20);
  const j=createJourney({route,toScene:(x,y,z)=>[x*100,y*100,z*100],
    toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>1});
  const outdoor=j.segments.find(s=>s.type==='outdoor-route');
  j.seek(outdoor.start+outdoor.duration*.5);
  assert.equal(j.sample().position[1],300);
  assert.equal(withSidewalkPath(original,0,{}),original);
});

test('cached sidewalk projection keeps the closed edge, end caps and ramp heights',()=>{
  const road={id:1,p:[[0,0],[6,8]]};
  const sw={road_id:1,p:road.p,w:2,rise:.15,spans:[[0,.2,.8]]};
  let calls=0;
  const floor=createJourneyGround({roads:[road],sidewalks:[sw]},(x,z)=>{calls++;return x-z;});
  for(const u of [0,.19,.2,.24,.5,.78,.8,.81,1]){
    for(const v of [-1.00001,-1,0,1,1.00001]){
      const x=6*u- .8*v,z=8*u+.6*v,t=Math.max(.2,Math.min(.8,(6*x+8*z)/100));
      const inside=Math.hypot(x-t*6,z-t*8)<=1;
      const ramp=Math.min(1,(t-.2)*10,(.8-t)*10);
      const expected=x-z+Math.max(.125,inside?.119+.15*ramp:0);
      calls=0;
      assert.ok(Math.abs(floor(x,z)-expected)<1e-10);
      assert.equal(calls,1,'one terrain sample per query');
    }
  }
});
