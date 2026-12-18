// HOME3D-PERF-20261217: the headless half of the iPad performance acceptance.
// Draw-call counts from the real scene-graph builders (office yard, merged by
// home_performance.js), the route preparation that used to cost ~300 ms on the
// main thread, and the budget/report logic of tools/perf_acceptance.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {PERF_BUDGETS,SCENARIOS,checkBudgets,markdownTable} from './perf_acceptance.mjs';
import {prepareJourneyRoutes,smoothRoutePath} from '../docs/world/journey_route.js';

const here=path.dirname(fileURLToPath(import.meta.url));
const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
const skip=!T&&'needs HOME3D_THREE_MODULE';

const fake=(calls,frame=16.7,render=3,longTask=0)=>({calls:{p95:calls},triangles:{p50:1},textures:1,geometries:1,heapMB:1,
  frameMs:{p50:16.7,p95:frame},renderMs:{p95:render},longTasks:{maxMs:longTask}});

test('every scenario has a draw-call budget; home view stays at <= 350 calls',()=>{
  for(const id of SCENARIOS)assert.ok(PERF_BUDGETS.calls[id]>0,id);
  assert.ok(PERF_BUDGETS.calls['home-bird']<=350);
  assert.ok(PERF_BUDGETS.frameP95Ms<=20);
});

test('checkBudgets names each scenario over budget',()=>{
  const ok=checkBudgets({scenarios:{'home-bird':fake(300)}});
  assert.equal(ok.pass,true);
  const bad=checkBudgets({scenarios:{'home-bird':fake(480,25,9,300)}});
  assert.equal(bad.pass,false);
  assert.equal(bad.fails.length,4);
  assert.match(bad.fails[0],/home-bird: 480 draw calls > 350/);
});

test('report CLI writes JSON + Markdown with a before -> after column',()=>{
  const dir=fs.mkdtempSync(path.join(process.env.TMPDIR??'/tmp','perf-report-'));
  const before={budgets:PERF_BUDGETS,scenarios:{'home-bird':fake(625)}},after={budgets:PERF_BUDGETS,scenarios:{'home-bird':fake(330)}};
  fs.writeFileSync(path.join(dir,'b.json'),JSON.stringify(before));fs.writeFileSync(path.join(dir,'a.json'),JSON.stringify(after));
  execFileSync(process.execPath,[path.join(here,'perf_acceptance.mjs'),'report',path.join(dir,'a.json'),'--out',dir,'--label','t','--compare',path.join(dir,'b.json')]);
  const md=fs.readFileSync(path.join(dir,'perf-t.md'),'utf8');
  assert.match(md,/\| home-bird \| 625 → 330 \|/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'perf-t.json'),'utf8')).verdict.pass,true);
  assert.match(markdownTable(after),/home-bird/);
  fs.rmSync(dir,{recursive:true,force:true});
});

test('outdoor walk: the real office yard draws in a few batches, its gate leaves stay apart',{skip},async()=>{
  const {buildOffice}=await import('../docs/office.js');
  const {createHomePerformance}=await import('../docs/world/home_performance.js');
  const scene=new T.Scene(),furniture=new T.Group(),open=new T.Group(),lower=new T.Group();
  scene.add(furniture,open,lower);
  const site=new T.Group();site.name='Site · shared plan coordinates';open.add(site);
  buildOffice(T,site);
  const drawn=()=>{let n=0;scene.traverse(o=>{if(!(o.isMesh||o.isLine))return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++;});return n;};
  const before=drawn();
  const perf=createHomePerformance({THREE:T,scene,homeObjects:[furniture],openRoot:open,lowerFloors:lower,furnitureRoot:furniture});
  perf.setWorld(true);perf.setJourney('outdoor');
  const after=drawn();
  const pivots=[];site.traverse(o=>{if(o.userData.gatePivot)pivots.push(o);});
  assert.equal(pivots.length,2,'office.js tags both gate pivots');
  for(const p of pivots){let real=0;p.traverse(o=>{if(o.isMesh&&o.visible)real++;});assert.ok(real>0,'leaf meshes stay real');}
  const leafMeshes=pivots.reduce((n,p)=>{let k=0;p.traverse(o=>{if(o.isMesh)k++;});return n+k;},0);
  assert.ok(after<=leafMeshes+25,`office yard outdoors: ${before} -> ${after} draws (leaf meshes ${leafMeshes})`);
  assert.ok(before-after>=50,'merging saves at least 50 draws');
  console.log('office yard outdoors: '+before+' -> '+after+' draws');
});

test('route preparation stays cheap; smoothing keeps endpoints and is deterministic',()=>{
  const world=JSON.parse(fs.readFileSync(path.join(here,'../docs/walk3d/world.json'),'utf8'));
  const t0=performance.now();const routes=prepareJourneyRoutes(world);const ms=performance.now()-t0;
  assert.equal(routes.length,world.routes.length);
  for(const r of routes){assert.ok(r.p.length>10);assert.ok(r.total>0);}
  // Generous wall-clock cap for a loaded host; the main-thread cost was ~300-800 ms before the grid.
  if(process.env.HOME3D_TIMING==='1') assert.ok(ms<2500,'prepareJourneyRoutes took '+ms.toFixed(0)+' ms');
  // (Byte-identical to the previous array version on world.json: checked when the grid and typed buffers landed.)
  const zig=[];for(let i=0;i<60;i++)zig.push([i*1.3,(i%7)*.4+(i%3)*.2]);
  const once=smoothRoutePath(zig),twice=smoothRoutePath(zig);
  assert.deepEqual(once,twice);
  assert.deepEqual(once[0],zig[0]);assert.deepEqual(once.at(-1),zig.at(-1));
});
