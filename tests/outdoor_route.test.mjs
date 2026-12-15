import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createOutdoorRoute,project,summit,home,approachAngle,nearSummit,advanceManual,
  returnHref,createProgressReporter} from '../docs/walk3d/outdoor.js';

const world=JSON.parse(await readFile(new URL('../docs/walk3d/world.json',import.meta.url),'utf8'));
const original=JSON.stringify(world.routes[0].p);
const route=createOutdoorRoute(world);
const close=(a,b)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6);

test('full route starts and ends at the hike home and visits the summit, bridge, park and main road',()=>{
  const start=project(home[1],home[0],world.origin);
  close(route.sample(0),start);
  close(route.sample(route.total),start);
  const stop=name=>route.stops.find(s=>s.name===name);
  const peak=stop('白鷺鷥山頂'),bridge=stop('錦帶橋（拱橋）');
  const park=stop('大湖公園游泳池'),road=stop('成功路五段');
  close(route.sample(peak.d),project(summit.lat,summit.lon,world.origin));
  close(route.sample(bridge.d),route.bridge[1]);
  assert.ok(peak.d<bridge.d && bridge.d<park.d && park.d<road.d && road.d<route.total);
  assert.ok(route.total>4000 && route.total<4100);
  assert.equal(summit.elevation,141.9);
  assert.equal(JSON.stringify(world.routes[0].p),original);
});

test('distance sampling is continuous and bounded along the entire loop',()=>{
  for(let d=0;d<route.total-.5;d+=17.3){
    const a=route.sample(d),b=route.sample(d+.5);
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<=.500001);
  }
  for(let i=0;i<route.points.length;i++)
    close(route.sample(route.distances[i]),route.points[i]);
  close(route.sample(-100),route.home);
  close(route.sample(route.total+100),route.home);
  assert.ok(route.distances.every((d,i)=>!i||d>=route.distances[i-1]));
});

test('camera yaw turns across the angle boundary by the short arc',()=>{
  const next=approachAngle(Math.PI-.1,-Math.PI+.1,1/60);
  assert.ok(next>Math.PI-.1 && next<Math.PI+.1);
  assert.equal(approachAngle(1,2,0),1);
});

test('summit annotation follows the named summit, including after earlier stops',()=>{
  const peak=route.stops.find(s=>s.name==='白鷺鷥山頂');
  assert.notEqual(route.stops[0].name,peak.name);
  assert.equal(nearSummit(route.stops,route.stops[0].d),false);
  assert.equal(nearSummit(route.stops,peak.d),true);
  assert.equal(nearSummit(route.stops,peak.d+12.01),false);
  assert.equal(nearSummit([],peak.d),false);
});

test('return link keeps the device and street entry',()=>{
  assert.equal(returnHref(new URLSearchParams('from=core&device=ipad13')),
    '../world_core.html?entry=street&device=ipad13');
  assert.equal(returnHref(new URLSearchParams('from=core')),'../world_core.html?entry=street');
});

test('manual touch movement reports position and distance at most ten times per second',()=>{
  const target=new EventTarget(),report=createProgressReporter(target),events=[];
  target.addEventListener('home3d-walk-progress',e=>events.push(e.detail));
  let distance=0;
  for(const [time,sign] of [[0,1],[50,1],[100,1],[200,-1],[300,-1],[400,-1]]){
    distance=advanceManual(distance,sign,.1,route.total);
    const [x,z]=route.sample(distance);
    report(time,{routeIndex:0,distance,total:route.total,x,z,elevation:22.6});
  }
  assert.equal(events.length,5);
  assert.ok(events[1].distance>events[0].distance);
  assert.ok(events[2].distance<events[1].distance);
  assert.equal(events[4].distance,0);
  assert.equal(events[0].routeIndex,0);
  close([events[0].x,events[0].z],route.sample(events[0].distance));
  assert.equal(events[0].total,route.total);
  assert.equal(events[0].elevation,22.6);
  assert.equal(advanceManual(route.total,1,.1,route.total),route.total);
});
