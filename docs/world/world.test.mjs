import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {createTerrainContext} from './layers/terrain.js';
import {World,createTransform,homeFootprint,TOWER_CENTER,distanceToRegion} from './world.js';

const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
const grade=model.buildingCore.lobby.grade;
const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
test('layers load once, unload outside range and clear when disabled',()=>{
  const children=new Set(),events=[];
  const root={add:o=>children.add(o),remove:o=>children.delete(o)};
  const world=new World({root,context:{}});
  world.addLayer({id:'test',region:[0,0,10,10],minDist:0,maxDist:5,
    build:()=>{events.push('build');return {};},dispose:()=>events.push('dispose')});
  assert.throws(()=>world.addLayer({id:'test'}));
  world.update(0,0); assert.equal(children.size,0);
  world.setEnabled(true);world.update(0,0);world.update(12,10);
  assert.equal(children.size,1);assert.deepEqual(events,['build']);
  world.update(16,10);assert.equal(children.size,0);
  world.update(0,0);world.setEnabled(false);
  assert.deepEqual(events,['build','dispose','build','dispose']);
});
test('spatial tiles honor distance and minimum distance',()=>{
  const objects=new Set(),world=new World({root:{add:o=>objects.add(o),remove:o=>objects.delete(o)},context:{}});
  world.addLayer({id:'tiles',region:[{key:'a',bounds:[0,0,10,10]},{key:'b',bounds:[20,0,30,10]}],
    minDist:2,maxDist:5,build:(_,tile)=>({key:tile.key}),dispose:()=>{}});
  world.setEnabled(true);world.update(14,5);
  assert.deepEqual([...objects].map(o=>o.key),['a']);
  world.update(24,5);assert.equal(objects.size,0);
  assert.equal(distanceToRegion(13,14,[0,0,10,10]),5);
});
test('tower center maps to the real footprint and transforms round trip',()=>{
  const footprint=homeFootprint(data);
  const t=createTransform(footprint,data.grid,grade);
  t.planToWorld(TOWER_CENTER[0]*100,TOWER_CENTER[1]*100).forEach((v,i)=>assert.ok(Math.abs(v-t.anchor[i])<1e-8));
  t.worldToPlan(...t.anchor).forEach((v,i)=>assert.ok(Math.abs(v-TOWER_CENTER[i]*100)<1e-8));
  const p=t.sceneToWorld(12,grade,34,400,500);
  assert.equal(p[1],t.altitude);
  t.worldToScene(...p,400,500).forEach((v,i)=>assert.ok(Math.abs(v-[12,grade,34][i])<1e-8));
  assert.throws(()=>createTransform([]));
});

test('home terrain and first-floor slab bottom share a grade within 5 cm',()=>{
  const t=createTransform(homeFootprint(data),data.grid,grade);
  const sourceHeight=gridHeight(data.grid,...t.anchor);
  const sceneOrigin=t.worldToScene(0,0,0,0,0);
  // This is the same translation and centimetre scaling used by the world root.
  const THREE={MeshLambertMaterial:class {},DoubleSide:2};
  const context=createTerrainContext(THREE,data,t);
  const sceneGround=context.ground(...t.anchor)*100+sceneOrigin[1];
  assert.ok(Math.abs(sourceHeight-t.altitude)<1e-8);
  assert.ok(Math.abs(sceneGround-grade)<=5);
  assert.ok(Math.abs(t.sceneToWorld(0,grade,0,0,0)[1]-sourceHeight)<=.05);
});

test('world can build tiles across frames without losing loaded tiles',()=>{
 const objects=new Set(),world=new World({root:{add:o=>objects.add(o),remove:o=>objects.delete(o)},context:{}});
 world.addLayer({id:'tiles',region:[0,1,2].map(i=>({key:String(i),bounds:[0,0,10,10]})),
   build:(_,t)=>({key:t.key}),dispose:()=>{}});
 world.setEnabled(true);
 let clock=0;const now=()=>clock++;
 assert.equal(world.update(0,0,{budgetMs:1,now}),false);assert.equal(objects.size,1);
 assert.equal(world.update(0,0,{budgetMs:1,now}),false);assert.equal(objects.size,2);
 assert.equal(world.update(0,0,{budgetMs:1,now}),true);assert.equal(objects.size,3);
});
