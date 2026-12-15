import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DOG_RING_COLORS,createDogRing,RING,DOG_RING_HEIGHT,ringNormal,RING_TILT} from './journey_rings.js';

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

test('the ring is a small halo (about 20 cm) floating above the dog head, never a disc around the body',()=>{
  assert.ok(RING.outer*2>=18&&RING.outer*2<=22,'ring diameter '+RING.outer*2);
  assert.ok(RING.glowOuter*2<=34,'the glow stays small');
  // A dog's head tops out near 50 cm: the ring centre is 25..30 cm above it.
  assert.ok(DOG_RING_HEIGHT-50>=25&&DOG_RING_HEIGHT-50<=32,'ring centre '+DOG_RING_HEIGHT);
});
test('the ring leans toward the camera but stays a roof over the dog (normal mostly up)',()=>{
  const n=ringNormal([0,78,0],[300,200,0]);
  assert.ok(Math.abs(Math.hypot(...n)-1)<1e-9);assert.ok(n[0]>0&&n[1]>.8&&Math.abs(n[2])<1e-9);
  assert.ok(Math.abs(n[0]/n[1]-RING_TILT)<1e-9);
  assert.deepEqual(ringNormal([5,5,5],[5,50,5]),[0,1,0]);
});
