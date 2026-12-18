import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as lanes from './layers/lanes.js';
import * as routes from './journey_route.js';
import * as streetLife from './layers/street_life.js';
import * as world from './world.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const segs=routes.prepareJourneyRoutes?.(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const net=lanes.laneNetwork?.(data);
const laneScooters=net?.lanes.flatMap(l=>lanes.laneScooters?.(net,l,segs)??[])??[];
const home=world.createTransform?.(world.homeFootprint?.(data),data.grid,0).anchor;
const streetScooters=streetLife.planStreetLife?.(data,home,segs).scooters??[];
const vehicles=[
  ...laneScooters.map((s,i)=>({x:s.x,z:s.z,tx:s.tx,tz:s.tz,source:'lane',i})),
  ...streetScooters.map((s,i)=>({x:s.p[0],z:s.p[1],tx:Math.sin(s.yaw),tz:Math.cos(s.yaw),source:'street_life',i}))
];
const halfLength=.90,halfWidth=.32,minGap=.30;
const axes=s=>[[s.tx,s.tz],[-s.tz,s.tx]];
const radius=(s,[x,z])=>halfLength*Math.abs(s.tx*x+s.tz*z)+halfWidth*Math.abs(-s.tz*x+s.tx*z);
const separated=(a,b)=>{
  const dx=b.x-a.x,dz=b.z-a.z;
  return [...axes(a),...axes(b)].some(([x,z])=>Math.abs(dx*x+dz*z)>=radius(a,[x,z])+radius(b,[x,z])+minGap-1e-9);
};

test('whole-world lane and street-life scooters have unique, clear parking footprints',()=>{
  assert.ok(laneScooters.length>0,'expected lane scooters across the world');
  assert.ok(streetScooters.length>30,'expected street-life scooters across the world');
  assert.ok(vehicles.length<10000,'scooter count should remain within a plausible range');
  const centers=new Map();
  for(const s of vehicles){
    assert.ok([s.x,s.z,s.tx,s.tz].every(Number.isFinite),`finite ${s.source} scooter`);
    assert.ok(Math.abs(Math.hypot(s.tx,s.tz)-1)<1e-6,`${s.source} direction is unit length`);
    const key=`${s.x.toFixed(6)},${s.z.toFixed(6)}`;
    assert.ok(!centers.has(key),`duplicate scooter center at ${key}: ${centers.get(key)} and ${s.source}`);
    centers.set(key,s.source);
  }
  // Broad phase only narrows candidate pairs; the verdict uses independent SAT projections.
  for(let i=0;i<vehicles.length;i++)for(let j=i+1;j<vehicles.length;j++){
    const a=vehicles[i],b=vehicles[j];
    if(Math.hypot(a.x-b.x,a.z-b.z)>3)continue;
    assert.ok(separated(a,b),`${a.source} scooter ${a.i} and ${b.source} scooter ${b.i} need ${minGap}m clearance`);
  }
});
