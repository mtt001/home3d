import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as streetHill from './layers/street_hill.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const roads=new Map(world.roads.filter(r=>['420466834','439390361'].includes(r.osm_id)).map(r=>[r.osm_id,r]));
const points=[...roads.get('439390361').p.slice(0,4).reverse(),roads.get('420466834').p[1]];
const zAt=x=>streetHill.uphillEdge?.(x);

test('uphillEdge follows OSM lane centres across the entire approach',()=>{
  for(const [i,[x,z]] of points.entries()){
    assert.ok(Math.abs(zAt(x)-z)<1e-9,`OSM point x=${x}`);
    if(!i)continue;
    const [a,b]=points[i-1];
    for(const t of [.25,.5,.75])
      assert.ok(Math.abs(zAt(a+t*(x-a))-(b+t*(z-b)))<1e-9);
  }
});

test('uphillEdge is continuous at every intermediate OSM bend',()=>{
  for(const [x] of points.slice(1,-1))
    assert.ok(Math.abs(zAt(x-1e-7)-zAt(x+1e-7))<1e-6);
});

const plan=streetHill.streetHill?.({
  ground:(x,z)=>x*.05+z*.01,
  transform:{worldToPlan:(x,z)=>[x*100,z*100],gradeCm:0,altitude:0}
});

test('yellow 30 reads left to right looking uphill (-X, right is -Z)',()=>{
  const bars=plan.items.filter(i=>i.tint===0xe4bb3a);
  const center=zAt(-17.2)*100;
  const three=bars.filter(i=>i.c[2]>center);
  const zero=bars.filter(i=>i.c[2]<center);
  assert.equal(three.length,5);
  assert.equal(zero.length,6);
  const stems=three.filter(i=>Math.abs(i.yaw)<.01);
  assert.equal(stems.length,2);
  assert.ok(stems.every(i=>i.c[2]<center+46));
});

test('sloping bay markings and tree forks have finite transforms and explicit paint',()=>{
  for(const i of plan.items){
    assert.ok(Number.isFinite(i.yaw)&&Number.isFinite(i.slope??0));
    assert.ok(Number.isInteger(i.tint)&&i.tint<=0xffffff);
  }
  const lines=plan.items.filter(i=>i.tint===0xf2ecdb&&i.c[0]>=-3000&&i.c[0]<-1865);
  assert.equal(lines.length,25);
  for(const i of lines)assert.ok(Math.abs(Math.tan(i.slope)-(.05+.01*(.4/27.9))/Math.hypot(1,.4/27.9))<1e-6);
});
