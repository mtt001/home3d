import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DOG_RING_COLORS,createDogRing,RING} from './journey_rings.js';

test('ring colours are the Sidekick ones: 瑪吉 #234b83, 莎拉 #5d3b7e',()=>{
  assert.deepEqual(DOG_RING_COLORS.map(c=>'#'+c.toString(16).padStart(6,'0')),['#234b83','#5d3b7e']);
});
test('each dog ring is a solid ring plus a wider, fainter additive halo in the same colour',()=>{
  class V{constructor(){this.x=0;}}
  const T={Group:class{constructor(){this.children=[];}add(c){this.children.push(c);}},
    Mesh:class{constructor(g,m){this.geometry=g;this.material=m;this.rotation={};}},
    RingGeometry:class{constructor(a,b){this.inner=a;this.outer=b;}},MeshBasicMaterial:class{constructor(o){Object.assign(this,o);}},
    DoubleSide:2,AdditiveBlending:2};
  for(const i of [0,1]){
    const r=createDogRing(T,i);
    assert.equal(r.core.material.color,DOG_RING_COLORS[i]);assert.equal(r.glow.material.color,DOG_RING_COLORS[i]);
    assert.ok(r.glow.material.opacity<r.core.material.opacity);assert.equal(r.glow.material.blending,T.AdditiveBlending);
    assert.ok(r.glow.geometry.outer>RING.outer&&r.glow.geometry.inner<RING.inner);
    assert.equal(r.group.children.length,2);
  }
});
test('the journey player draws the dog rings in the follow and wide views, not in first person',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/createDogRing\(T,/);
  assert.match(src,/mode\.value!=='first'/);
});
