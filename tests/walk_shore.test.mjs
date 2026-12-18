import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {waterTerrainGrid} from '../docs/world/layers/water.js';
import {gridHeight} from '../docs/walk3d/terrain_minimap.js';

const data=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
const source=data.grid;
const grid=waterTerrainGrid(data);

test('shoreline terrain changes gently across both axes at target points',()=>{
  for(const [x,z] of [[92.15,-708.02],[161.02,-962.11]]){
    for(const [dx,dz] of [[1,0],[0,1]]){
      assert.ok(Math.abs(gridHeight(grid,x+dx,z+dz)-gridHeight(grid,x,z))<=.46,
        `slope exceeds 0.46 m near (${x}, ${z}) along (${dx}, ${dz})`);
    }
  }
});

test('lake interior stays flat and distant terrain is unchanged',()=>{
  const lake=data.water.find(w=>w.n==='大湖');
  const [x,z]=lake.p.reduce((sum,p)=>[sum[0]+p[0]/lake.p.length,sum[1]+p[1]/lake.p.length],[0,0]);
  const level=gridHeight(grid,x,z);
  assert.ok(Math.abs(level-(15.6-.06))<1e-6);
  for(const [dx,dz] of [[1,0],[0,1]])assert.ok(Math.abs(gridHeight(grid,x+dx,z+dz)-level)<1e-6);
  for(const [x,z] of [[1000,1000],[-1000,-1000],[0,1000]])
    assert.equal(gridHeight(grid,x,z),gridHeight(source,x,z));
  assert.notEqual(grid.h,source.h);
});

test('crosswalk 10 breaks the lane paint and gutter but keeps strips outside the crossing',async()=>{
  const {laneNetwork,laneTileContent,routeSegments}=await import('../docs/world/layers/lanes.js');
  const net=laneNetwork(data),segs=routeSegments({data});
  const lane=net.lanes.find(l=>l.id==='road:203578982');
  const zebra=data.crosswalks.find(c=>c.id==='crosswalk:10');
  const count=(i,crosswalks)=>laneTileContent({...net,crosswalks},()=>0,{items:[{lane,i}]},segs).pos.length;
  const i=lane.pts.findIndex(p=>Math.hypot(p.x+364.7,p.z+359.5)<.05);
  assert.ok(i>5);
  assert.ok(count(i,[zebra])<count(i,[]));
  assert.equal(count(i-5,[zebra]),count(i-5,[]));
});
