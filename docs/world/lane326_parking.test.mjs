import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as lanes from './layers/lanes.js';
import * as routes from './journey_route.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const segs=routes.prepareJourneyRoutes?.(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));

const distance=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);};

test('lane 326 south-side parking follows OSM road 439390361',()=>{
  const net=lanes.laneNetwork?.(data);
  const lane=net?.lanes.find(l=>l.id==='road:439390361');
  assert.ok(net&&lane,'mapped lane must exist');
  const row=(lanes.laneScooters?.(net,lane,segs)??[]).filter(s=>s.x>=-160&&s.x<=-42);
  assert.ok(row.length>=9,'expected at least 9 south-side scooters');
  const road=data.roads.find(r=>r.id===lane.id).p;
  for(const s of row){
    assert.equal(s.marked,true);
    assert.ok(s.tz>.96,'scooter must point south');
    assert.ok(Math.abs(Math.hypot(s.tx,s.tz)-1)<1e-6,'direction must have unit length');
    const d=Math.min(...road.slice(1).map((b,i)=>distance([s.x,s.z],road[i],b)));
    assert.ok(d>=1.93&&d<=2.06,`road clearance ${d}m`);
    assert.ok(lanes.footprintClear?.(s.x,s.z,s.tx,s.tz,.9,.3,segs));
  }
  for(let i=0;i<row.length;i++)for(let j=i+1;j<row.length;j++)assert.ok(Math.hypot(row[i].x-row[j].x,row[i].z-row[j].z)>=.94,'scooter footprints overlap');
});

test('the uphill batches draw a complete box around every parked scooter',()=>{
  const net=lanes.laneNetwork?.(data);
  const tile=net.tiles.find(t=>t.key==='-1,-1');
  const {pos,scooters}=lanes.laneTileContent?.(net,()=>0,tile,segs);
  const marked=scooters.filter(s=>s.marked);
  assert.ok(marked.length>=9);
  const corners=new Set();
  for(let i=0;i<pos.length;i+=3){
    if(Math.abs(pos[i+1]-.166)<1e-6)corners.add([pos[i].toFixed(4),pos[i+2].toFixed(4)].join());
  }
  for(const s of marked)for(const u of [-.95,.95])for(const v of [-.47,.47]){
    const x=s.x+s.tx*u-s.tz*v,z=s.z+s.tz*u+s.tx*v;
    assert.ok(corners.has([x.toFixed(4),z.toFixed(4)].join()),'missing bay corner');
  }
});
