import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint} from './world.js';
import {prepareJourneyRoutes} from './journey_route.js';
import {planStreetLife} from './layers/street_life.js';
import * as lanes from './layers/lanes.js';
import * as gaps from './layers/street_gaps.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,0);
const home=transform.anchor;
const segs=prepareJourneyRoutes(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const net=lanes.laneNetwork(data),lane=net.lanes.find(l=>l.id===gaps.GAPS.laneId);
const scooters=lanes.laneScooters(net,lane,segs);
const plan=gaps.planStreetGaps({data,segs,scooters});
const near=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};

test('326巷 has 5-8 parked cars, one under a silver cover, clear of the walk route and scooters',()=>{
  assert.ok(plan.cars.length>=5&&plan.cars.length<=8,'cars '+plan.cars.length);
  assert.equal(plan.cars.filter(c=>c.covered).length,1);
  assert.ok(new Set(plan.cars.map(c=>c.color)).size>=4);
  for(const c of plan.cars){
    assert.ok(lanes.footprintClear(c.x,c.z,c.tx,c.tz,gaps.GAPS.carHalfLen,gaps.GAPS.carHalfWid,segs,lanes.LANE.routeClear),'car on the route at '+c.x+','+c.z);
    for(const [a,b] of segs)assert.ok(near([c.x,c.z],a,b)>=gaps.GAPS.carHalfWid+.3,'centre too close to the route');
    for(const s of scooters)assert.ok(Math.hypot(s.x-c.x,s.z-c.z)>gaps.GAPS.carHalfLen,'car over a scooter');
  }
});

test('median, arrows, hedges, bench and plate are planned on 金湖路',()=>{
  assert.ok(plan.median.length>20&&plan.studs.length>=2*plan.median.length-1);
  assert.ok(plan.arrows.length>=4&&plan.arrows.some(a=>a.kind==='right'));
  assert.ok(plan.hedges.length>20&&plan.bench&&plan.plate);
  for(const o of [...plan.median,...plan.hedges,...plan.arrows])for(const [a,b] of segs)assert.ok(near([o.x,o.z],a,b)>=.6);
});

const ground=()=>transform.altitude;
const layout=gaps.streetGaps({ground,transform,data});

test('the layout is finite, uses the shared front batch and adds no text canvases',()=>{
  const had='document' in globalThis,prev=globalThis.document;let canvases=0;
  globalThis.document={createElement:()=>{canvases++;throw Error('canvas');}};
  try{
    const L=gaps.streetGaps({ground,transform,data});
    assert.ok(L.items.length>300);
    assert.equal(canvases,0);
  }finally{if(had)globalThis.document=prev;else delete globalThis.document;}
  const all=[...layout.items,...layout.blobs];
  assert.ok(all.every(o=>o.finish==='front'&&o.c.every(Number.isFinite)&&o.s.every(x=>x>0)));
  assert.ok(!/document|canvas|fillText|labelTexture/.test(readFileSync(new URL('./layers/street_gaps.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'')));
});

test('no utility pole or wire within 80 m of home or the origin, and none added by the gaps layer',()=>{
  const life=planStreetLife(data,home,segs);
  for(const c of [home,[0,0]]){
    for(const {p} of life.poles)assert.ok(Math.hypot(p[0]-c[0],p[1]-c[1])>80.7);
    for(const [a,b] of life.spans)assert.ok(near(c,a.p,b.p)>80.7);
  }
  const tall=layout.items.filter(i=>i.s[1]>250&&Math.min(i.s[0],i.s[2])<12);
  for(const i of tall){
    const [x,z]=transform.planToWorld(i.c[0],i.c[2]);
    for(const c of [home,[0,0]])assert.ok(Math.hypot(x-c[0],z-c[1])>80.7,'pole-like piece near home');
  }
});

test('parked cars share the front batch, have four hubs each and a clear curb',()=>{
  const hubs=layout.items.filter(o=>o.tint===0x9da2a4);
  assert.equal(hubs.length,4*plan.cars.length);
  for(const car of plan.cars){
    const wheels=hubs.filter(o=>{
      const [x,z]=transform.planToWorld(o.c[0],o.c[2]);
      return Math.hypot(x-car.x,z-car.z)<2;
    });
    assert.equal(wheels.length,4);
    assert.ok(wheels.every(w=>w.finish==='front'));
    const index=lane.pts.findIndex(q=>q.x<=car.x)-1;
    assert.ok(index>=0);
    assert.equal(lane.types[-Math.sign(lane.pts[index].nz)][index].type,'none');
  }
});

test('scooter has two tyre contacts, a raised seat and handlebars within one instance',()=>{
  const {pos,col}=lanes.scooterParts();
  assert.equal(pos.length,col.length);
  assert.ok(pos.length/9<=144);
  const points=Array.from({length:pos.length/3},(_,i)=>pos.slice(i*3,i*3+3));
  assert.equal(new Set(points.filter(([,y])=>y===0).map(([x])=>x)).size,2);
  assert.ok(points.some(([x,y,z])=>x<0&&y>.75&&Math.abs(z)>.15));
  assert.ok(points.some(([x,y,z])=>x>0&&y>1&&Math.abs(z)>=.3));
});

test('the slope lattice has planting and a leafy bush of several masses, not one smooth oval',()=>{
  assert.ok(layout.shrubs.length>=20,'shrubs '+layout.shrubs.length);
  assert.ok(layout.shrubs.every(s=>[s.x,s.y,s.z,s.r,s.h,...s.color].every(Number.isFinite)&&s.color.every(c=>c>=0&&c<=1)));
  // the oval was one ball 2.2 m long and 0.7 m through
  assert.ok(!layout.blobs.some(b=>b.s[0]>100&&b.s[1]<40));
});
