import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coreFlights,resolveCore,CORE} from './building_core.js';
import {createCoreNav} from './world_core_nav.js';

// Audit of the walk plan's stair runs against building_core (read-only). Finding: the plan's upper flight ends one tread
// before building_core's ramp end (1075 instead of 1051 on 2F-4F, 1049 instead of 1031 on the 1F return flight), and that is
// deliberate in the geometry too: building_core lays its 3F/4F/... landing slab up to incoming.xEnd+tread (1075) over the
// last tread of the upper flight (the treads k=0..risers-2 reach 1051, the slab covers 1051..1075 at the upper level). A walker
// must therefore be on the slab there, and the plan's top-of-ramp is the slab edge. Extending the ramp to 1051 would put the
// walker's feet inside the 14 cm slab and break the stair connectivity tests, so the plan is kept; these tests pin the
// relationship so a change on either side is noticed.
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url),'utf8'));
const nav=createCoreNav(resolveCore(model.buildingCore));

test('the plan\'s upper flight tops out at the landing slab edge of building_core (incoming.xEnd + tread)',()=>{
  // the upper flight of floor f ends at the landing slab of floor f+1, which building_core lays to xEnd + tread of this flight
  for(const f of [0,1,2]){
    const a=coreFlights(f)[1];
    const slabEdge=a.xEnd+a.tread,zc=(a.z0+a.z1)/2;
    const surf=nav.plan.surfaces.filter(s=>s.kind==='stairs'&&zc>=s.z0&&zc<=s.z1&&s.x1-s.x0>40&&Math.abs(s.height(s.x0,zc)-(a.y+a.risers*a.rise))<.5);
    assert.ok(surf.length>0,`floor ${f}: upper flight surface`);
    assert.equal(Math.min(...surf.map(s=>s.x0)),slabEdge,'ramp top at the slab edge');
    assert.ok(Math.abs(surf[0].height(slabEdge,zc)-(a.y+a.risers*a.rise))<.01,'full height where the slab starts');
  }
});

test('the plan\'s lower flights run from the first nosing to the last tread of building_core (same span and heights)',()=>{
  for(const f of [1,2]){
    const a=coreFlights(f)[0],zc=(a.z0+a.z1)/2,end=a.s0+a.dir*(a.risers-1)*a.tread;
    const surf=nav.plan.surfaces.filter(s=>s.kind==='stairs'&&zc>=s.z0&&zc<=s.z1&&s.x1-s.x0>40&&Math.abs(s.height(s.x0,zc)-a.y)<.5);
    assert.ok(surf.length>0,`floor ${f}: lower flight surface`);
    assert.equal(Math.min(...surf.map(s=>s.x0)),a.s0);
    assert.equal(Math.max(...surf.map(s=>s.x1)),end);
    assert.ok(Math.abs(surf[0].height(end,zc)-(a.y+a.risers*a.rise))<.01);
  }
  assert.equal(CORE.stair.counts[1],16,'8+8 risers');
});
