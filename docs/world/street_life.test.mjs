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
  assert.equal(plan.poles.length,1);
  const all=[...plan.trash,plan.mailbox,plan.busStop,plan.bench,plan.store,...plan.scooters,...plan.poles];
  for(const o of all){assert.ok(o.p.every(Number.isFinite));assert.ok(Math.hypot(o.p[0]-home[0],o.p[1]-home[1])<=STREET_LIFE.radius+1);}
});
test('props keep clear of the journey routes and the zebra crossings',()=>{
  for(const o of [...plan.trash,plan.mailbox,plan.busStop,plan.bench,plan.store,...plan.scooters,...plan.poles]){
    for(const [a,b] of segs)assert.ok(near(o.p,a,b)>=.85,'on the route at '+o.p);
  }
  for(const o of [...plan.trash,...plan.scooters])for(const c of data.crosswalks)assert.ok(near(o.p,c.p[0],c.p[1])>=STREET_LIFE.zebraClear-.01);
});
test('only the documented upper lane pole is built, never synthetic spans',()=>{
  assert.equal(plan.poles[0].lane,'road:439390361');
  assert.ok(Math.abs(plan.poles[0].p[0]+100)<3);
  assert.deepEqual(plan.spans,[]);
  assert.deepEqual(planStreetLife(data,home,segs,{radius:80}).poles,[]);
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

test('buried services spare both the origin and home, including mid-span',()=>{
  for(const center of [home,[0,0]]){
    for(const {p} of plan.poles)assert.ok(Math.hypot(p[0]-center[0],p[1]-center[1])>80.7);
    for(const [a,b] of plan.spans)assert.ok(near(center,a.p,b.p)>80.7);
  }
  assert.ok(plan.poles.some(({p})=>Math.hypot(...p)>100));
});

import * as front from './layers/street_front.js';
import * as hill from './layers/street_hill.js';
import * as district from './layers/street_district.js';
import * as lanes from './layers/lanes.js';
test('three detail plans use shared instancing, finite geometry and the sampled grade',()=>{
  const transform=createTransform(homeFootprint(data),data.grid,0);
  for(const draw of [front.streetFront,hill.streetHill,district.streetDistrict]){
    const layout=draw?.({ground:()=>transform.altitude,transform});
    const raised=draw?.({ground:()=>transform.altitude+1,transform});
    assert.ok(layout.items.length>50);
    const all=[...layout.items,...layout.blobs];
    assert.ok(all.every(o=>o.finish==='front'&&o.c.every(Number.isFinite)&&o.s.every(x=>x>0)));
    assert.ok(all.some((o,i)=>raised.items[i]&&Math.abs(raised.items[i].c[1]-o.c[1]-100)<.001));
  }
});
test('a row of scooters fits the bend without displacing the route',()=>{
  const net=lanes.laneNetwork?.(data);
  const lane=net.lanes.find(l=>l.id==='road:420466834');
  const row=lanes.laneScooters?.(net,lane,segs).filter(s=>s.x>-30&&s.x<-18.7&&s.tz===1);
  assert.equal(row.length,12);
  for(const s of row)assert.ok(lanes.footprintClear?.(s.x,s.z,s.tx,s.tz,.9,.3,segs));
});

test('road markings stay flat and all four posts carry slanted bands',()=>{
  const transform=createTransform(homeFootprint(data),data.grid,0);
  const {items,blobs}=front.streetFront?.({ground:()=>transform.altitude,transform});
  const stripes=items.filter(i=>i.slope===.55);
  assert.equal(stripes.length,4*4*6);
  assert.ok(stripes.every(i=>i.c[1]>transform.gradeCm+15));
  assert.equal(blobs.filter(b=>b.tint===0x494d4b).length,6);
  assert.ok(items.filter(i=>i.c[1]<transform.gradeCm+20).every(i=>!i.slope));
});

test('guard house ridge runs above the grilled window with two joined slopes',async()=>{
  const house=await import('./layers/guardhouse.js');
  const {items}=house.guardhouseLayout?.();
  const roof=items.filter(i=>i.finish==='roofTop');
  assert.equal(roof.length,2);
  assert.ok(roof[0].slope<0&&roof[0].slope===-roof[1].slope);
  const ridge=roof.map(i=>i.c[2]-Math.sign(i.slope)*i.s[0]/2*Math.cos(i.slope));
  assert.ok(Math.abs(ridge[0]-ridge[1])<4);
});

test('the standalone junction yields to the world without hiding the yard',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const site=await import('../site.js');
  const yard=new T.Group();
  site.buildSite?.(T,yard);
  const local=yard.getObjectByName('Standalone junction');
  assert.ok(local.visible&&local.children.length>10);
  yard.userData.setWorldJunction?.(true);
  assert.ok(!local.visible&&yard.visible);
  yard.userData.setWorldJunction?.(false);
  assert.ok(local.visible);
});
