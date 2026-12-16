import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint} from './world.js';
import {prepareJourneyRoutes} from './journey_route.js';
import {planStreetLife,buildStreetLifeMeshes,STREET_LIFE} from './layers/street_life.js';
import {vehicleModel,LIGHT_SPEC} from './layers/traffic.js';
import {MAX_WALKERS} from './layers/pedestrians.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const home=createTransform(homeFootprint(data),data.grid,0).anchor;
const segs=prepareJourneyRoutes(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const plan=planStreetLife(data,home,segs);
const near=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};

test('street life plan has every prop type, all finite, in range',()=>{
  assert.ok(plan.trash.length>=3&&plan.mailbox&&plan.busStop&&plan.bench&&plan.store);
  assert.ok(plan.scooters.length>30&&plan.scooters.length<=STREET_LIFE.maxScooters);
  assert.ok(plan.poles.length>=4&&plan.spans.length>=3);
  const all=[...plan.trash,plan.mailbox,plan.busStop,plan.bench,plan.store,...plan.scooters,...plan.poles];
  for(const o of all){assert.ok(o.p.every(Number.isFinite));assert.ok(Math.hypot(o.p[0]-home[0],o.p[1]-home[1])<=STREET_LIFE.radius+1);}
});
test('props keep clear of the journey routes and the zebra crossings',()=>{
  for(const o of [...plan.trash,plan.mailbox,plan.busStop,plan.bench,plan.store,...plan.scooters,...plan.poles]){
    for(const [a,b] of segs)assert.ok(near(o.p,a,b)>=.85,'on the route at '+o.p);
  }
  for(const o of [...plan.trash,...plan.scooters])for(const c of data.crosswalks)assert.ok(near(o.p,c.p[0],c.p[1])>=STREET_LIFE.zebraClear-.01);
});
test('the 326 lane has utility poles joined by overhead wire spans',()=>{
  for(const [a,b] of plan.spans)assert.ok(Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1])<40);
});
test('mixed traffic: vans have lights, more pedestrians',()=>{
  assert.ok(LIGHT_SPEC.van.front>0&&MAX_WALKERS>=8);
});
const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
test('with real three the whole street life is 2 draws (one merged mesh, one instanced scooter mesh)',{skip:!T},()=>{
  const meshes=buildStreetLifeMeshes(T,plan,()=>0,vehicleModel(T,'scooter'));
  assert.equal(meshes.length,2);
  assert.ok(meshes[1].isInstancedMesh&&meshes[1].count===plan.scooters.length);
  for(const kind of ['blue','sand','van','scooter','bus'])assert.ok(vehicleModel(T,kind).attributes.position.count>0);
});
