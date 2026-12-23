import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planDressing,createJourneyDressing,CAPACITY,CLEAR,LAMP_OFFSET} from './journey_dressing.js';
import {lampRegistry} from './layers/dusk.js';
import {groundCover} from './layers/vegetation.js';

const run=options=>{const g=planDressing(options);let r;while(!(r=g.next()).done);return r.value;};
const trail={path:[[0,0],[200,0]],source:{roads:[{p:[[0,0],[200,0]],w:2,k:'footway'}],buildings:[{p:[[40,1],[50,1],[50,9],[40,9]]}],water:[]}};
const street={path:[[0,4.5],[200,4.5]],source:{roads:[{p:[[0,0],[200,0]],w:8,k:'residential'}],sidewalks:[{p:[[0,4.5],[200,4.5]],w:2}],buildings:[],water:[]}};

test('an unlit trail gets low lamps beside it, never on it or in a house',()=>{
  const plan=run(trail);
  assert.ok(plan.lamps.length>=12,'about one every 11 m, found '+plan.lamps.length);
  for(const l of plan.lamps){
    assert.ok(Math.abs(Math.abs(l.z)-LAMP_OFFSET)<1e-6);
    assert.ok(!(l.x>39.7&&l.x<50.3&&l.z>.65),'lamp in the house');
  }
  assert.ok(plan.lamps.every((l,i)=>!i||Math.hypot(l.x-plan.lamps[i-1].x,l.z-plan.lamps[i-1].z)>=9.5));
  assert.equal(plan.covers.length,0,'no manholes on a dirt trail');
  assert.deepEqual(run(trail),plan,'deterministic');
});
test('verge planting and benches stay clear of the path',()=>{
  const plan=run(trail);
  assert.ok(plan.tufts.length>500&&plan.flowers.length>10&&plan.litter.length>100&&plan.benches.length>=2);
  for(const q of [...plan.tufts,...plan.flowers])assert.ok(Math.abs(q.z)>=CLEAR,'on the path: '+q.z);
  for(const b of plan.benches)assert.ok(Math.abs(b.z)>2);
});
test('a street walk gets covers and drain grates, no path lamps, nothing growing on the paving',()=>{
  const plan=run(street);
  assert.equal(plan.lamps.length,0);assert.equal(plan.benches.length,0);
  assert.ok(plan.covers.some(c=>c.seed===0)&&plan.covers.some(c=>c.seed===1));
  for(const q of plan.tufts)assert.ok(Math.abs(q.z)>4.2&&Math.abs(q.z-4.5)>1.2);
});
test('an existing street lamp is not doubled',()=>{
  const all=run(trail),first=all.lamps[0];
  const plan=run({...trail,lamps:[[first.x,first.z]]});
  assert.ok(plan.lamps.every(l=>Math.hypot(l.x-first.x,l.z-first.z)>=9));
});
test('the home lane keeps the shrub out of the drawn carriageway',()=>{
  const data=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  assert.ok(!groundCover(data).some(({p})=>Math.hypot(p[0]+5.17,p[1]+22.09)<1));
});

const module_=process.env.HOME3D_THREE_MODULE;
test('nothing is built indoors; outdoors eight draws at most and lamps join the shared glow',{skip:!module_},async()=>{
  const T=await import(module_);
  const context={ground:()=>0,transform:{anchor:[0,0],worldToScene:(x,y,z)=>[x*100,y*100,z*100]}};
  const scene=new T.Scene(),queue=[];
  const d=createJourneyDressing({THREE:T,scene,context,source:trail.source,cx:0,cy:0,path:trail.path,idle:f=>queue.push(f)});
  d.update(20,0,0);
  assert.equal(scene.children.length,0);assert.equal(queue.length,0);assert.equal(d.plan,null);
  d.update(20,0,1);
  while(queue.length)queue.shift()();
  assert.ok(d.plan.lamps.length);
  d.update(20,0,1);d.update(20,0,1);
  const group=scene.getObjectByName('Walk dressing');
  assert.ok(group.children.length<=8);
  let triangles=0;
  for(const m of group.children){
    const g=m.geometry,count=g.index?Math.min(g.drawRange.count,g.index.count):g.attributes.position.count;
    if(m.isInstancedMesh){assert.ok(m.count<=m.instanceMatrix.count);triangles+=count/3*m.count;}else triangles+=count/3;
  }
  assert.ok(triangles<11000,'triangles near the party: '+triangles);
  assert.ok(d.heads.length>0&&d.heads.length<=CAPACITY.lamps);
  assert.equal([...lampRegistry(context).sources.values()][0].length,d.plan.lamps.length);
  d.update(20,0,0);assert.equal(group.visible,false);assert.equal(d.heads.length,0);
  d.dispose();
  assert.equal(scene.children.length,0);assert.equal(lampRegistry(context).sources.size,0);
});
