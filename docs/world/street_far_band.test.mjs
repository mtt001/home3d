import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint} from './world.js';
import {prepareJourneyRoutes} from './journey_route.js';
import * as band from './layers/street_far_band.js';
import * as hill from './layers/street_hill.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,0);
const home=transform.anchor;
const segs=prepareJourneyRoutes(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const near=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};
const plan=band.planFarBand({data,segs,home});
const ground=()=>transform.altitude;
const layout=band.streetFarBand({ground,transform,data});
const points=()=>[...plan.rails,...plan.posts,...plan.lamps,...plan.trees,...plan.slats,...plan.medianTrees,...plan.bungalows,
  ...(plan.hut?[plan.hut]:[]),...(plan.stop?[{x:plan.stop.pole[0],z:plan.stop.pole[1]},{x:plan.stop.bench[0],z:plan.stop.bench[1]}]:[])];

test('the plan has every fact item of the band',()=>{
  assert.ok(plan.rails.length>=12&&plan.posts.length>=12,'railing');
  assert.ok(plan.lamps.length>=3,'lamps');
  assert.ok(plan.trees.length>=4,'white-flowering trees');
  assert.ok(plan.hut&&plan.slats.length>=1,'brick hut and slat fence');
  assert.ok(plan.medianTrees.length>=3,'median trees');
  assert.ok(plan.bungalows.length>=2,'bungalows');
  assert.ok(plan.stop,'bus stop');
});

test('geometry is finite, uses the shared batches, and follows the sampled grade',()=>{
  const all=[...layout.items,...layout.blobs];
  assert.ok(layout.items.length>200&&layout.items.length<900,'items '+layout.items.length);
  assert.ok(layout.blobs.length>20&&layout.blobs.length<150);
  assert.ok(all.every(o=>o.finish==='front'&&o.c.every(Number.isFinite)&&o.s.every(x=>Number.isFinite(x)&&x>0)));
  assert.equal(layout.items.filter(i=>i.lampHeight).length,plan.lamps.length,'one light per lantern');
  const raised=band.streetFarBand({ground:()=>transform.altitude+1,transform,data});
  assert.equal(raised.items.length,layout.items.length);
  assert.ok(layout.items.every((o,i)=>Math.abs(raised.items[i].c[1]-o.c[1]-100)<.001));
});

test('everything stands inside the 80-150 m band',()=>{
  for(const p of points()){
    assert.ok(band.inBand(p.x,p.z,home),'outside the band at '+p.x+','+p.z);
    assert.ok(Math.hypot(p.x-home[0],p.z-home[1])>=80.7&&Math.hypot(p.x,p.z)>=80.7);
    assert.ok(Math.min(Math.hypot(p.x-home[0],p.z-home[1]),Math.hypot(p.x,p.z))<=150.5);
  }
});

test('nothing stands on the walk route',()=>{
  for(const p of points())for(const [a,b] of segs)assert.ok(near([p.x,p.z],a,b)>=.9,'on the route at '+p.x+','+p.z);
});

test('no lettering: no canvases, document or text in the layer',()=>{
  const had='document' in globalThis,prev=globalThis.document;let canvases=0;
  globalThis.document={createElement:()=>{canvases++;throw Error('canvas');}};
  try{band.streetFarBand({ground,transform,data});}finally{if(had)globalThis.document=prev;else delete globalThis.document;}
  assert.equal(canvases,0);
  assert.ok(!/document|canvas|fillText|labelTexture/.test(readFileSync(new URL('./layers/street_far_band.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'')));
});

test('without map data the layer is empty and street_hill still works; with data it merges the band',()=>{
  assert.equal(band.streetFarBand({ground,transform}).items.length,0);
  const bare=hill.streetHill({ground,transform}),full=hill.streetHill({ground,transform,data});
  assert.ok(bare.items.length>50);
  assert.equal(full.items.length,bare.items.length+layout.items.length);
  assert.equal(full.blobs.length,bare.blobs.length+layout.blobs.length);
});

test('triangle budget: well under 3 % of a 570k scene',()=>{
  const tris=layout.items.length*12+layout.blobs.length*80;
  assert.ok(tris<17000,'triangles '+tris);
});
