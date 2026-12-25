import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRoadGeometry} from '../docs/walk3d/road-geometry.js';

const NOSING=0x6f604d;
for(const slope of [.5,-.5])test(`hillside steps: each tread has a dark edge on its downhill side (slope ${slope})`,()=>{
  const beams=[],batch={tri(){},quad(){}};
  buildRoadGeometry({roads:[{k:'steps',w:2,p:[[0,0],[8,0]]}]},
    {streets:batch,paths:batch,surfaces:[],ground:x=>x*slope,beam:(a,b,width,height,color)=>beams.push({a,b,color})});
  const edges=beams.filter(s=>s.color===NOSING),treads=beams.filter(s=>s.color!==NOSING);
  assert.equal(edges.length,treads.length);
  treads.forEach((tread,i)=>{
    const lowEnd=slope<0?tread.b[0]:tread.a[0],edge=edges[i],xs=[edge.a[0],edge.b[0]].sort((x,y)=>x-y);
    assert.ok(Math.abs((slope<0?xs[1]:xs[0])-lowEnd)<1e-9,`edge ${i} is not at the low end`);
    assert.ok(xs[1]-xs[0]<=.0701);
    assert.ok(edge.a[1]>tread.a[1],'drawn on top of the tread');
  });
});

test('a level stretch of a stepped path gets no dark edges',()=>{
  const colors=[],batch={tri(){},quad(){}};
  buildRoadGeometry({roads:[{k:'steps',w:2,p:[[0,0],[8,0]]}]},
    {streets:batch,paths:batch,surfaces:[],ground:()=>0,beam:(a,b,width,height,color)=>colors.push(color)});
  assert.ok(colors.length>0);
  assert.equal(colors.filter(c=>c===NOSING).length,0);
});
