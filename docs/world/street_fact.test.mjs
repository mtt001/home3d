import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTransform,homeFootprint} from './world.js';
import {prepareJourneyRoutes} from './journey_route.js';
import * as fact from './layers/street_fact.js';
import * as gate from './layers/gate.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,0);
const home=transform.anchor;
const segs=prepareJourneyRoutes(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const near=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};
const plan=fact.planFact();
const ground=()=>transform.altitude;
const layout=fact.streetFact({ground,transform});

test('the plan holds the numeral, planter, ferns, domes, moss and bollards',()=>{
  assert.ok(plan.paint.length>=9&&plan.paint.length<=12,'bars '+plan.paint.length);
  assert.equal(plan.domes.length,3);
  assert.ok(plan.wall.length>=6&&plan.ferns.length>=12&&plan.moss.length>=15);
  assert.equal(plan.bollards.length,2);
  assert.equal(plan.trees.length,2);
});

test('geometry is finite and rides the shared front and lamp batches',()=>{
  const all=[...layout.items,...layout.blobs];
  assert.ok(layout.items.length>100&&layout.items.length<500,'items '+layout.items.length);
  assert.ok(layout.blobs.length<120);
  assert.ok(all.every(o=>['front','lamp'].includes(o.finish)&&o.c.every(Number.isFinite)&&o.s.every(x=>x>0)));
  assert.equal(layout.items.filter(i=>i.finish==='lamp'&&i.s[0]>6).length,3,'three lamp pools');
});

test('everything sits within 80 m of the home building or the origin and follows the sampled grade',()=>{
  const raised=fact.streetFact({ground:()=>transform.altitude+1,transform});
  assert.equal(raised.items.length,layout.items.length);
  assert.ok(layout.items.every((o,i)=>Math.abs(raised.items[i].c[1]-o.c[1]-100)<.001));
  const pts=[...plan.paint,...plan.ferns,...plan.domes,...plan.moss,...plan.posts.map(p=>({x:p[0],z:p[1]})),
    ...plan.bollards.map(p=>({x:p[0],z:p[1]})),...plan.trees.map(p=>({x:p[0],z:p[1]})),plan.rock];
  for(const p of pts)assert.ok(Math.min(Math.hypot(p.x-home[0],p.z-home[1]),Math.hypot(p.x,p.z))<80.7,'too far '+p.x+','+p.z);
});

test('nothing stands on the walk route and the planter keeps clear of it',()=>{
  const pts=[...plan.ferns,...plan.domes,...plan.posts.map(p=>({x:p[0],z:p[1]})),
    ...plan.bollards.map(p=>({x:p[0],z:p[1]})),...plan.trees.map(p=>({x:p[0],z:p[1]})),plan.rock];
  for(const p of pts)for(const [a,b] of segs)assert.ok(near([p.x,p.z],a,b)>=.6,'on the route at '+p.x+','+p.z);
  for(const w of plan.wall)for(const [a,b] of segs)assert.ok(near(w.a,a,b)>=.6&&near(w.b,a,b)>=.6);
});

test('the "30" is bars on the asphalt, not text, and the layer adds no canvases or lettering',()=>{
  const had='document' in globalThis,prev=globalThis.document;let canvases=0;
  globalThis.document={createElement:()=>{canvases++;throw Error('canvas');}};
  try{fact.streetFact({ground,transform});}finally{if(had)globalThis.document=prev;else delete globalThis.document;}
  assert.equal(canvases,0);
  assert.ok(!/document|canvas|fillText|labelTexture/.test(readFileSync(new URL('./layers/street_fact.js',import.meta.url),'utf8').replace(/\/\/.*$/gm,'')));
  const bars=layout.items.filter(i=>i.tint===0xe9bd2a);
  assert.equal(bars.length,plan.paint.length);
  assert.ok(bars.every(i=>i.s[1]<2&&!i.slope),'paint is flat');
  const xs=plan.paint.map(p=>p.x);
  assert.ok(Math.min(...xs)>fact.FACT.laneX-1.2&&Math.max(...xs)<fact.FACT.laneX+1.2,'on the lane centre');
});

test('the gate layer pulls the fact layer in through a namespace import',()=>{
  const src=readFileSync(new URL('./layers/gate.js',import.meta.url),'utf8');
  assert.match(src,/import \* as fact from '\.\/street_fact\.js'/);
  assert.match(src,/fact\.streetFact\?\.\(context\)/);
  assert.equal(typeof gate.gateLayer,'function');
});
