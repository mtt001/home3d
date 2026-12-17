import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nearbyStreet,panorama} from './journey_streetview.js';
const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
test('326 巷 sidewalk uses walker location and compass direction',()=>{
  assert.equal(nearbyStreet(world.roads,-76.7,-21.2).n,'金湖路326巷');
  for(const [dx,dz,bearing] of [[0,-1,0],[1,0,90],[0,1,180],[-1,0,270],[-1,-1,315]]){
    const p=panorama(world.origin,-76.7,-21.2,dx,dz);
    const q=new URL(p.embed).searchParams;
    assert.equal(p.heading,bearing);
    assert.equal(q.get('cbp'),'12,'+bearing+',0,0,0');
    assert.equal(q.get('cbll'),new URL(p.maps).searchParams.get('viewpoint'));
    const [lat,lon]=q.get('cbll').split(',').map(Number);
    assert.ok(Math.abs(lat-25.0739911)<.00001&&Math.abs(lon-121.6034395)<.00001);
  }
});
test('summit and isolated trail retain 3D',()=>{
  assert.equal(nearbyStreet(world.roads,-10.8,-511.3),null);
  assert.equal(nearbyStreet([{k:'steps',p:[[0,0],[2,0]]}],1,0),null);
  const road={k:'residential',w:6,p:[[0,0],[10,0]]};
  assert.equal(nearbyStreet([road],5,6),road);
  assert.equal(nearbyStreet([road],20,0),null);
});
