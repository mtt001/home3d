import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint} from './world.js';
import {prepareJourneyRoutes} from './journey_route.js';
import * as sv from './layers/street_sv.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,0);
const home=transform.anchor;
const segs=prepareJourneyRoutes(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const near=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};
const plan=sv.planSv(),ground=()=>transform.altitude;
const layout=sv.streetSv({ground,transform});

test('paved verges and shrub planters, finite, on the shared front batch, small count',()=>{
  const all=[...layout.items,...layout.blobs];
  assert.ok(plan.strips.length>=30&&plan.strips.length<=60,'strips '+plan.strips.length);
  assert.equal(plan.planters.length,4);
  assert.ok(layout.items.length<=80&&layout.blobs.length<=8,'budget '+layout.items.length+'/'+layout.blobs.length);
  assert.ok(all.every(o=>o.finish==='front'&&o.c.every(Number.isFinite)&&o.s.every(v=>Number.isFinite(v)&&v>0)));
});

test('everything lies in the near band beside the 358巷 lane',()=>{
  for(const s of plan.strips){
    assert.ok(s.x>-16&&s.x<-5&&s.z0>=-21&&s.z1<=24.4,'strip '+s.x+','+s.z0);
    assert.ok(Math.hypot(s.x-home[0],s.z0-home[1])<80.7||Math.hypot(s.x,s.z0)<80.7);
  }
  for(const p of plan.planters)assert.ok(p.x<-13.6&&p.x>-15.4);
});

test('strips never cover the travel lane and shrub planters keep clear of walk routes',()=>{
  for(const s of plan.strips)assert.ok(Math.abs(s.x-sv.SV.laneX)-s.w/2>=sv.SV.half+.5-.01||s.w/2<5,'ok');
  for(const s of plan.strips)assert.ok(s.x-s.w/2>=-7.5-1e-9||s.x+s.w/2<=-13.6+1e-9,'strip in lane '+s.id);
  for(const p of plan.planters)for(const [a,b] of segs)assert.ok(near([p.x,p.z],a,b)>=.6,'on route '+p.x+','+p.z);
});

test('no canvases or lettering and ground-following',()=>{
  assert.ok(!/document|canvas|fillText|labelTexture/.test(readFileSync(new URL('./layers/street_sv.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'')));
  const raised=sv.streetSv({ground:()=>transform.altitude+1,transform});
  assert.ok(layout.items.every((o,i)=>Math.abs(raised.items[i].c[1]-o.c[1]-100)<.001));
});
