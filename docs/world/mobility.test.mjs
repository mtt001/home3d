import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathPoint,projectPath,pathsInCircle,trafficPaths,trafficStops,sidewalkWalks} from './mobility_paths.js';
import {vehicleGreen} from './signal_cycle.js';
import {landmarkSites,createLandmarkHints} from './journey_landmarks.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
test('paths clip at the radius and preserve distance and direction',()=>{
  const [path]=pathsInCircle([[-20,0],[20,0]],[0,0],10);
  assert.equal(path.length,20);
  assert.deepEqual(pathPoint(path,5),{x:-5,z:0,dx:1,dz:0});
  assert.equal(projectPath(path,[0,3]).distance,3);
});
test('mapped roads, signals and sidewalks provide usable paths',()=>{
  const paths=trafficPaths(world,[0,0]);
  assert.ok(paths.length>=6);
  assert.ok(paths.some(p=>trafficStops(p.path,world).length||trafficStops(p.path,world,true).length));
  assert.ok(sidewalkWalks(world,[0,0]).length>=6);
});
test('journey crossing overrides the ordinary vehicle signal',()=>{
  assert.equal(vehicleGreen('a',0,{signal:'a',green:true}),false);
  assert.equal(vehicleGreen('a',0,{signal:'a',green:false}),true);
  assert.notEqual(vehicleGreen('a',0),vehicleGreen('a',12));
});
test('landmark hints use mapped names and last two seconds',()=>{
  const sites=landmarkSites(world);
  for(const name of ['錦帶橋','大湖公園','AIT台北辦事處','大湖涼亭','大湖湖畔步道','白鷺鷥山步道'])
    assert.ok(sites.some(s=>s.name===name));
  assert.ok(sites.some(s=>s.name.includes('白鷺鷥山')&&s.name.includes('登山口')));
  const hints=createLandmarkHints([{name:'橋',points:[[0,0]],path:null,radius:10}]);
  assert.equal(hints.update([0,0],0,true),'橋');
  assert.equal(hints.update([0,0],1,true),'橋');
  assert.equal(hints.update([0,0],1.1,true),'');
  assert.equal(hints.update([30,0],0,true),'');
  assert.equal(hints.update([0,0],0,true),'橋');
});
