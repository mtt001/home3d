// The walked line keeps to the pavement walk3d/pedestrian.js draws beside it, clear of lamps and posts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareJourneyRoutes} from './journey_route.js';
import {drawnSpans,HOME_KEEP} from './journey_pavement.js';
import {buildPavement} from '../walk3d/pedestrian.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const near=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return [Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t),t];
};
// what is drawn: the pavement builder itself, with the two spans the pavement layer cuts
const sidewalks=world.sidewalks.map(sw=>({...sw,spans:sw.spans.flatMap(span=>
  sw.id==='sidewalk:23759366:1'&&span[0]===2?[[2,.81,1]]:sw.id==='sidewalk:1323084279:1'&&span[0]===27?[]:[span])}));
const height=buildPavement({roads:world.roads,sidewalks,crosswalks:world.crosswalks},{quad(){},finish(){}},()=>0,near);
const paved=(x,z)=>height(x,z)>-Infinity;
const ROADS=new Set(['primary','secondary','tertiary','residential','service','unclassified','trunk']);
const roads=world.roads.filter(r=>!r.br&&ROADS.has(r.k)).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b,r.w/2]));
const onRoad=(x,z)=>roads.some(([a,b,half])=>near(x,z,a,b)[0]<half);
const zebra=(x,z)=>world.crosswalks.some(c=>near(x,z,c.p[0],c.p[1])[0]<3);
const samples=p=>{
  const out=[];let acc=0,d=0;
  for(let i=1;i<p.length;i++){
    const a=p[i-1],b=p[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    while(acc<l){const u=acc/l;out.push({x:a[0]+(b[0]-a[0])*u,z:a[1]+(b[1]-a[1])*u,tx:(b[0]-a[0])/l,tz:(b[1]-a[1])/l,d});acc+=.5;d+=.5;}
    acc-=l;
  }
  return out;
};
const gapTo=(x,z,p)=>{let best=Infinity;for(let i=1;i<p.length;i++)best=Math.min(best,near(x,z,p[i-1],p[i])[0]);return best;};
const length=p=>p.slice(1).reduce((n,q,i)=>n+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
const before=prepareJourneyRoutes(world,{pavement:false}),after=prepareJourneyRoutes(world);
const lamps=[...world.details.points,...world.details.derived].filter(o=>o.class==='street_lamp').map(o=>o.placement||o.p);

test('the pavement geometry used matches what is drawn',()=>{
  let checked=0;
  for(const s of drawnSpans(world)){
    const x=(s.a.p[0]+s.b.p[0])/2,z=(s.a.p[1]+s.b.p[1])/2;
    for(const k of [-.9,0,.9])assert.ok(paved(x+(s.a.v[0]+s.b.v[0])/2*k,z+(s.a.v[1]+s.b.v[1])/2*k));
    checked++;
  }
  assert.ok(checked>300);
});

for(const id of [0,1,2])
  test(`route ${id}: on the pavement beside it, off the kerb edge, clear of lamps, with no step or detour`,()=>{
    const old=before[id].p,now=after[id].p,pts=samples(now);
    const spurs=samples(old).filter(s=>!zebra(s.x,s.z)&&roads.some(([a,b,h])=>h-near(s.x,s.z,a,b)[0]>1.5)).map(s=>[s.x,s.z]);
    let beside=0,edge=0,lamp=0,steps=0,last=null;
    for(const {x,z,tx,tz,d} of pts){
      const home=[now[0],now.at(-1)].some(h=>Math.hypot(x-h[0],z-h[1])<HOME_KEEP-5);
      const off=gapTo(x,z,old);
      if(home)assert.ok(off<.35,`the start moved ${off.toFixed(2)} m at ${d} m`);
      // the offset from the old line changes gently: no sideways step
      // (not measured where the old line had a spur into the middle of a road: that is what was taken out)
      if(last!==null&&Math.abs(off-last)>.3&&!spurs.some(([u,v])=>Math.hypot(x-u,z-v)<8))steps++;
      last=off;
      const at=r=>[[x-tz*r,z+tx*r],[x+tz*r,z-tx*r]];
      if(!paved(x,z)&&onRoad(x,z)&&!zebra(x,z)&&[.5,1,1.5,2,2.5].some(r=>at(r).some(q=>paved(...q))))beside++;
      if(paved(x,z)&&!zebra(x,z)&&at(.6).some(q=>!paved(...q)&&onRoad(...q)))edge++;
      if(!home&&paved(x,z)&&lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.5))lamp++;
      assert.ok(off<3,`moved ${off.toFixed(2)} m at ${d} m`);
    }
    assert.equal(steps,0,'sideways steps');
    assert.ok(beside<pts.length*.004,`${beside} samples in the road beside a pavement`);
    assert.ok(edge<pts.length*.008,`${edge} samples on the kerb edge`);
    assert.ok(lamp<=2,`${lamp} samples through a lamp`);
    assert.ok(Math.abs(length(now)-length(old))<12,`length ${length(old).toFixed(0)} -> ${length(now).toFixed(0)}`);
  });

test('a turn mapped on a road’s centre line does not take him to the middle of it',()=>{
  const deep=(x,z)=>Math.max(0,...roads.map(([a,b,h])=>h-near(x,z,a,b)[0]));
  for(const id of [1]){
    const count=p=>samples(p).filter(({x,z})=>deep(x,z)>1.5&&!zebra(x,z)).length;
    assert.ok(count(after[id].p)<=count(before[id].p)-10,`route ${id}: ${count(before[id].p)} -> ${count(after[id].p)} samples`);
  }
});

test('west of the parked cars he walks on the concrete apron, not in the road',()=>{
  const road=world.roads.find(r=>r.id==='road:439390361').p;
  const offset=(x,z)=>Math.min(...road.slice(1).map((b,i)=>near(x,z,road[i],b)[0]));
  for(const id of [0,1,2]){
    const west=samples(after[id].p).filter(({x,z})=>x<-175&&x>-205&&offset(x,z)<6);
    assert.ok(west.length>20,'route '+id);
    for(const {x,z} of west)assert.ok(offset(x,z)>3.2&&offset(x,z)<5,`route ${id} at ${x.toFixed(0)},${z.toFixed(0)}: ${offset(x,z).toFixed(2)} m`);
  }
});
