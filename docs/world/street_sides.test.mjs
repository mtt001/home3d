import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as sides from './layers/street_sides.js';
import * as lanes from './layers/lanes.js';
import * as plants from './layers/vegetation.js';
const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const edges=sides.serviceEdges?.(data);

test('side details follow existing footprints only, within 80 m and independent of polygon winding',()=>{
  assert.equal(edges.length,4);
  assert.deepEqual(sides.serviceEdges?.({buildings:[]}),[]);
  assert.deepEqual(sides.serviceEdges?.({buildings:data.buildings.map(({p})=>({p:[...p].reverse()}))}),edges);
  let triangles=0;
  const vertex=p=>assert.ok(p.every(Number.isFinite)&&Math.hypot(p[0]+5.5,p[2]+4.65)<80);
  const mesh={
    tri(a,b,c){[a,b,c].forEach(vertex);triangles++;},
    quad(a,b,c,d){[a,b,c,d].forEach(vertex);triangles+=2;},
    box(a,b,c,d){[a,b,c,d].forEach(vertex);triangles+=10;}
  };
  for(const edge of edges)sides.emitBay?.(mesh,edge,(x,z)=>22+.01*x-.02*z,c=>c);
  assert.ok(triangles>500&&triangles<5000);
});

test('apron parking uses the lane collision plan and excludes procedural grass',()=>{
  const net=lanes.laneNetwork?.(data),segs=lanes.routeSegments?.({data});
  const parked=net.lanes.flatMap(l=>lanes.laneScooters?.(net,l,segs)).filter(s=>s.service);
  assert.equal(parked.length,5);
  for(const s of parked){
    assert.ok(sides.onApron?.(edges,s.x,s.z));
    assert.ok(lanes.footprintClear?.(s.x,s.z,s.tx,s.tz,.9,.32,segs));
    assert.ok(net.building(s.x,s.z).d>1);
  }
  assert.ok(!plants.groundCover?.(data).some(({p})=>sides.onApron?.(edges,...p)));
});
