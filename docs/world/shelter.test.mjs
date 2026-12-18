import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as shelter from './shelter.js';
import {journeyRain} from './journey_rain.js';

const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');

test('arcade footprint is a 4-corner ring on the inward side of the edge', () => {
  const f=shelter.arcadeFootprint([0,0],[10,0],[0,1],2.6,3);
  assert.deepEqual(f.pts,[[0,0],[10,0],[10,-2.6],[0,-2.6]]);
  assert.equal(f.top,3);
});

test('sheltered() tests the quad and the roof height, either winding', () => {
  const set=shelter.createShelterSet();
  set.q.set([0,0,100,0,100,50,0,50]);set.top[0]=300;set.count=1;
  assert.equal(shelter.sheltered(set,50,100,25),true);
  assert.equal(shelter.sheltered(set,50,350,25),false);   // above the roof
  assert.equal(shelter.sheltered(set,150,100,25),false);  // outside
  set.q.set([0,50,100,50,100,0,0,0]);                      // reversed ring
  assert.equal(shelter.sheltered(set,50,100,25),true);
  set.count=0;
  assert.equal(shelter.sheltered(set,50,100,25),false);
});

test('registry versions on register and unregister', () => {
  const ctx={},reg=shelter.shelterRegistry(ctx);
  const off=shelter.registerShelters(ctx,[{pts:[[0,0],[1,0],[1,1],[0,1]],top:3}]);
  assert.equal(reg.version,1);off();assert.equal(reg.version,2);off();assert.equal(reg.version,2);
});

function fakeThree(){
  class Obj{constructor(){this.position={set(){}};}}
  return {
    BufferGeometry:class{setAttribute(){}dispose(){}},
    BufferAttribute:class{constructor(a){this.array=a;}},
    LineSegments:class extends Obj{constructor(g,m){super();this.material=m;this.visible=true;}},
    LineBasicMaterial:class{dispose(){}}
  };
}
test('rain streaks under a shelter collapse to a point, others keep their length', () => {
  const T=fakeThree(),root={add(){},remove(){}};
  let pts=null;
  T.BufferAttribute=class{constructor(a){pts=a;}};
  const rain=journeyRain(T,root,null);
  // A roof covering the whole 1600 cm box around the walker.
  rain.setShelters([{q:[-900,-900,900,-900,900,900,-900,900],top:5000}]);
  rain.update([0,0,0],1,.016);
  for(let k=0;k<660;k++)assert.equal(pts[k*6+4],pts[k*6+1],'under the roof: zero-length streak');
  rain.setShelters([]);
  rain.update([0,0,0],1,.016);
  let long=0;for(let k=0;k<660;k++)if(pts[k*6+1]-pts[k*6+4]>1)long++;
  assert.ok(long>500,'no shelters: streaks are drawn');
});

test('wiring: arcades register shelters; lighting syncs them; far lamps and puddles are optional calls', () => {
  assert.match(read('./layers/buildings.js'),/shelterLib\.registerShelters\?\./);
  assert.match(read('./layers/buildings_detail.js'),/shelterLib\.arcadeFootprint\?\./);
  const l=read('./journey_lighting.js');
  assert.match(l,/shelterLib\.shelterRegistry\?\./);
  assert.match(l,/puddleLib\.createPuddles\?\./);
  assert.match(l,/duskLights\.registerLamps\?\./);
});
