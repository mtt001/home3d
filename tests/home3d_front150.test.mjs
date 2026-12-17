import test from 'node:test';
import assert from 'node:assert/strict';
import {facadeStyle} from '../docs/world/layers/neighbour_facades.js';

test('facadeStyle includes an OSM building within 150m of the viewing frontage',()=>{
  const building={osm_id:987654321,p:[[-110,0],[-98,0],[-98,12],[-110,12]],h:18,levels:6};
  const style=facadeStyle(building);
  assert.ok(style);
  assert.equal(style.h,18);
  assert.equal(style.levels,6);
});

test('facadeStyle excludes buildings outside 150m',()=>{
  const building={osm_id:987654321,p:[[151,0],[163,0],[163,12],[151,12]],h:18,levels:6};
  assert.equal(facadeStyle(building),null);
});

test('facadeStyle excludes the south-east area',()=>{
  const building={osm_id:987654321,p:[[80,80],[92,80],[92,92],[80,92]],h:18,levels:6};
  assert.equal(facadeStyle(building),null);
});

test('facadeStyle excludes OSM id 480862188',()=>{
  const building={osm_id:480862188,p:[[-110,0],[-98,0],[-98,12],[-110,12]],h:18,levels:6};
  assert.equal(facadeStyle(building),null);
});

test('facadeStyle preserves manual styles',()=>{
  const manual={style:'customFacade',h:12,levels:4,tint:0x123456};
  assert.equal(facadeStyle(manual),manual);
});

test('facadeStyle does not mutate the building or its footprint',()=>{
  const building={osm_id:987654321,p:[[-110,0],[-98,0],[-98,12],[-110,12]],h:18,levels:6};
  const before=structuredClone(building);
  facadeStyle(building);
  assert.deepEqual(building,before);
});

test('roof zones reuse finishes without inheriting the reference building height',()=>{
  const block=(x,z)=>facadeStyle({osm_id:99,p:[[x,z],[x+5,z],[x+5,z+5],[x,z+5]],h:9});
  assert.equal(block(-115,4).levels,3);
  assert.equal(block(-115,4).h,9);
  assert.notEqual(block(-115,4).roof,block(110,-55).roof);
});
