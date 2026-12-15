import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSummitGrid,SUMMIT_RADIUS} from '../docs/walk3d/summit_grid.js';
import {gridHeight,routeProfile} from '../docs/walk3d/terrain_minimap.js';
import {project,summit} from '../docs/walk3d/outdoor.js';

const world=JSON.parse(readFileSync(new URL('../docs/walk3d/world.json',import.meta.url)));
const center=project(summit.lat,summit.lon,world.origin);

test('runtime summit reaches 141.9 m without changing the source DEM',()=>{
  const original=world.grid.h.slice(),grid=createSummitGrid(world);
  assert.notEqual(grid.h,world.grid.h);
  assert.deepEqual(world.grid.h,original);
  assert.ok(Math.abs(gridHeight(grid,...center)-141.9)<1e-8);
  assert.ok(Math.max(...grid.h)<142.1);
  assert.ok(gridHeight(world.grid,...center)<130);
});

test('radial adjustment fades to zero and leaves distant terrain unchanged',()=>{
  const grid=createSummitGrid(world),g=world.grid;
  let changed=0;
  for(let i=0;i<g.h.length;i++){
    const x=g.x0+(i%g.nx)*g.step,z=g.z0+Math.floor(i/g.nx)*g.step;
    const d=Math.hypot(x-center[0],z-center[1]);
    if(d>=SUMMIT_RADIUS)assert.equal(grid.h[i],g.h[i]);
    else if(grid.h[i]!==g.h[i])changed++;
  }
  assert.ok(changed>100);
  const rise=d=>gridHeight(grid,center[0]+d,center[1])-gridHeight(g,center[0]+d,center[1]);
  assert.ok(rise(24)>rise(48)&&rise(48)>rise(72));
  assert.ok(Math.abs(rise(SUMMIT_RADIUS+2*g.step))<1e-8);
});

test('route profiles use the same derived terrain heights',()=>{
  const grid=createSummitGrid(world);
  const profile=routeProfile(world.routes[0],grid);
  assert.ok(Math.max(...profile.map(p=>p.elevation))>141.5);
  for(let i=0;i<profile.length;i++){
    assert.equal(profile[i].elevation,gridHeight(grid,...world.routes[0].p[i]));
  }
  const other=routeProfile(world.routes[1],grid);
  assert.deepEqual(other,routeProfile(world.routes[1],world.grid));
});
