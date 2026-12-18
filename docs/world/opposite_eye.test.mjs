import test from 'node:test';
import assert from 'node:assert/strict';
import * as facades from './layers/neighbour_facades.js';
import * as detail from './layers/buildings_detail.js';
import * as district from './layers/street_district.js';

test('opposite arcade follows the north edge and clears generic AC housings',()=>{
  const b={id:'building:480956922',p:[[43.1,58.7],[43.1,69.4],[63.1,69.4],[63.1,58.7]]};
  const style=facades.facadeStyle?.(b),quads=[];
  const batch={quad:(...q)=>quads.push(q)};
  const ground=(x,z)=>20+.015*x+.01*z;
  facades.drawStyle?.({},batch,batch,b,detail.buildingEdges?.(b.p),style,
    {floor:22,top:31,storey:3,levels:3,seed:1,ground,toward:[0,-1]});
  const vertices=quads.flatMap(q=>q.slice(0,4));
  assert.ok(vertices.length>100);
  for(const [x,y,z] of vertices){
    assert.ok([x,y,z].every(Number.isFinite));
    assert.ok(z>=55.19&&z<=58.701);
    if(z<55.21)assert.ok(Math.abs(y-ground(x,z)-.137)<1e-6);
  }
  const glass=quads.filter(q=>[0x425459,0x58696c].includes(q[4]));
  assert.ok(glass.length>=4);
  for(const q of glass)assert.ok(q.slice(0,4).every(v=>58.7-v[2]>.48));
  const planes=key=>quads.filter(q=>q[4]===key);
  assert.ok(planes(0x94674b).length>=4,'shop counters');
  assert.ok(planes(0x554137).length>=12,'three shelves per bay');
  assert.ok(planes(0xffdfa1).length>=4&&planes(0xffdfa1).every(q=>q[5]<-1),'pendants use clock emission');
  assert.ok(planes(0xe58c42).some(q=>q[5]<0),'lit colour bands');
  assert.equal(facades.facadeStyle?.({id:'building:480862188'}),null);
});

test('west gate returns and screen stay on the property side of the road',()=>{
  const kit=district.streetDistrict?.({ground:()=>0,transform:{
    altitude:0,gradeCm:0,worldToPlan:(x,z)=>[100*x,100*z]}});
  const local=kit.items.filter(o=>o.c[0]>-2000);
  assert.ok(local.length>50);
  for(const item of local)assert.ok(item.c[0]+item.s[0]/2<=-1355);
});
