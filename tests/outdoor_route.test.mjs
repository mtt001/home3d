import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createOutdoorRoute,project,summit,approachAngle} from '../docs/walk3d/outdoor.js';

const world=JSON.parse(await readFile(new URL('../docs/walk3d/world.json',import.meta.url),'utf8'));
const original=JSON.stringify(world.routes[0].p);
const route=createOutdoorRoute(world);
const close=(a,b)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6);

test('starts at home, visits the specified summit and crosses the named bridge before returning',()=>{
  close(route.sample(0),world.home);
  close(route.sample(route.total),world.home);
  close(route.sample(route.stops[0].d),project(summit.lat,summit.lon,world.origin));
  close(route.sample(route.stops[1].d),route.bridge[0]);
  assert.ok(route.stops[0].d<route.stops[1].d && route.stops[1].d<route.total);
  assert.equal(summit.elevation,141.9);
  assert.equal(JSON.stringify(world.routes[0].p),original);
});

test('distance sampling is continuous, bounded and retraces the outbound path',()=>{
  for(let d=0;d<route.total/2;d+=17.3){
    close(route.sample(d),route.sample(route.total-d));
    const a=route.sample(d),b=route.sample(d+.5);
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<=.500001);
  }
  close(route.sample(-100),world.home);
  close(route.sample(route.total+100),world.home);
});

test('camera yaw turns across the angle boundary by the short arc',()=>{
  const next=approachAngle(Math.PI-.1,-Math.PI+.1,1/60);
  assert.ok(next>Math.PI-.1 && next<Math.PI+.1);
  assert.equal(approachAngle(1,2,0),1);
});
