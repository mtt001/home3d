import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gridHeight,routeProfile,mapProjection,terrariumHeight,gridLatLon,routeHeading,validateTerrariumGrid} from '../docs/walk3d/terrain_minimap.js';
const w=JSON.parse(readFileSync(new URL('../docs/walk3d/world.json',import.meta.url)));
test('triangle interpolation follows terrain mesh and clamps edges',()=>{
  const g={nx:2,nz:2,x0:0,z0:0,step:1,h:[0,10,20,80]};
  assert.equal(gridHeight(g,.25,.25),7.5);
  assert.equal(gridHeight(g,.75,.75),47.5);
  assert.equal(gridHeight(g,5,5),80);
});
test('north-up projection has equal scale and preserves orientation',()=>{
  const p=mapProjection([[0,0],[100,100]],200,100,10);
  const a=p([0,0]),b=p([100,100]);
  assert.equal(b[0]-a[0],80);assert.equal(b[1]-a[1],80);
});
test('actual route profiles have increasing distances within DEM bounds',()=>{
  const g=w.grid;
  assert.equal(g.h.length,g.nx*g.nz);
  for(const r of w.routes){
    const profile=routeProfile(r,g);
    assert.equal(profile.length,r.p.length);
    assert.ok(profile.at(-1).distance>1000);
    for(let i=0;i<r.p.length;i++){
      const [x,z]=r.p[i];
      assert.ok(x>=g.x0&&x<=g.x0+(g.nx-1)*g.step);
      assert.ok(z>=g.z0&&z<=g.z0+(g.nz-1)*g.step);
      assert.ok(Number.isFinite(profile[i].elevation));
      if(i)assert.ok(profile[i].distance>=profile[i-1].distance);
    }
  }
});
test('summit coordinate samples close to the stored DEM height',()=>{
  const peak=w.poi.find(p=>p.n==='白鷺鷥山');
  assert.ok(peak&&peak.k==='peak');
  assert.ok(Math.abs(gridHeight(w.grid,...peak.p)-peak.e)<5);
});

test('Terrarium decoding interpolates global z15 pixels',()=>{
  const size=256*2**15,lon=360*(size/2+.5)/size-180;
  const h=terrariumHeight(0,lon,(x,y)=>[128,40+(x>size/2?4:0),128]);
  assert.ok(Math.abs(h-42.5)<1e-6);
});
test('world coordinates map back to the summit location',()=>{
  const peak=w.poi.find(p=>p.n==='白鷺鷥山');
  const [lat,lon]=gridLatLon(w.origin,...peak.p);
  assert.ok(Math.abs(lat-25.0784255)<1e-7);
  assert.ok(Math.abs(lon-121.6040929)<1e-7);
  assert.ok(Math.abs(gridHeight(w.grid,...peak.p)-127.72375)<1e-6);
});
test('heading follows distance on the return leg and skips duplicate points',()=>{
  const r={p:[[0,0],[0,0],[10,0],[10,0],[0,0]]};
  const profile=routeProfile(r,{nx:2,nz:2,x0:0,z0:0,step:10,h:[0,0,0,0]});
  assert.equal(routeHeading(r.p,profile,0),0);
  assert.equal(Math.abs(routeHeading(r.p,profile,15)),Math.PI);
  assert.equal(Math.abs(routeHeading(r.p,profile,20)),Math.PI);
});
test('all route projections fit the map without axis distortion',()=>{
  for(const r of w.routes){
    const project=mapProjection(r.p,480,336,24);
    for(const p of r.p){
      const [x,y]=project(p);
      assert.ok(x>=24-1e-8&&x<=456+1e-8&&y>=24-1e-8&&y<=312+1e-8);
    }
  }
});

test('offline validation counts errors and rejects missing pixels',()=>{
  const world={origin:{lat:0,lon:0},grid:{nx:2,nz:2,x0:0,z0:0,step:8,h:[42.5,42.5,42.5,43]}};
  const result=validateTerrariumGrid(world,()=>[128,42,128]);
  assert.equal(result.samples,4);
  assert.equal(result.failures,1);
  assert.equal(result.maxError,.5);
  assert.throws(()=>validateTerrariumGrid(world,()=>{throw Error('missing tile');}),/missing tile/);
});
