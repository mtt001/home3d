import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gridHeight,routeProfile,mapProjection} from '../docs/walk3d/terrain_minimap.js';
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
