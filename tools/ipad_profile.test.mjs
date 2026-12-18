import assert from 'node:assert/strict';
import test from 'node:test';
import { slowest, summarize } from './ipad_profile.mjs';

test('summarize frame metrics and missing heap', () => {
  const result = summarize([
    { ms: 10, calls: 4, triangles: 100, heap: 20 },
    { ms: 20, calls: 8, triangles: 300, heap: 50 },
    { ms: 40, calls: 12, triangles: 500, heap: null },
    { ms: 100, calls: 16, triangles: 700, heap: 30 },
  ]);
  assert.deepEqual(result, { fps50: 25, fps95: 100, ms95: 100, calls95: 16, tri95: 700, heapMax: 50 });
  assert.equal(summarize([{ ms: 16, calls: 1, triangles: 2 }]).heapMax, null);
});

test('slowest returns the top three frames at least 500ms apart', () => {
  const frames = [
    { t: 0, ms: 90 }, { t: 100, ms: 120 }, { t: 500, ms: 80 },
    { t: 700, ms: 110 }, { t: 1200, ms: 70 }, { t: 1800, ms: 60 },
  ];
  assert.deepEqual(slowest(frames), [frames[1], frames[3], frames[4]]);
});

import * as water from '../docs/world/layers/water.js';
import * as veg from '../docs/world/layers/vegetation.js';
import * as route from '../docs/world/journey_route.js';

test('shore depth matches full polygon scan including a concave inlet',()=>{
  const poly=[[0,0],[80,0],[80,80],[40,36],[0,80]];
  const T={DataTexture:class{constructor(data){this.data=data}}};
  const {texture}=water.shoreField?.(T,poly,40);
  for(let j=0;j<40;j++)for(let i=0;i<40;i++){
    const p=[2*i+1,2*j+1];
    const depth=veg.inPolygon?.(p,poly)?Math.min(1,veg.polygonDistance?.(p,poly)/16):0;
    assert.equal(texture.data[(j*40+i)*4],Math.round(depth*255));
  }
});
test('bridge lookup pads both sides across negative cells and shared boundaries',()=>{
  const ground=route.createJourneyGround?.({roads:[{br:true,w:3,p:[[-64,31.8],[64,31.8]]}]},()=>0);
  for(const x of [-65,-32,0,32,65]){
    assert.equal(ground(x,32.1),.14+1.05);
    assert.equal(ground(x,34),.125);
  }
});
