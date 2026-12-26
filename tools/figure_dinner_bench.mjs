import { performance } from 'node:perf_hooks';
import { readFileSync } from 'node:fs';
import { load } from './motion_fixture.mjs';
import { station } from '../docs/owner_life.js';
import { createNav } from '../docs/fpv_nav.js';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
const {avatar}=await load();
avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
let triangles=0;
avatar.root.traverseVisible(o=>{
  if(o.isMesh && o.geometry)triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
});
const life={...station('eat',model.furniture,nav,nav.spawn()),weight:1,choreography:true};
const opts={visible:true,dt:1/60,x:life.seat.x,z:life.seat.y,yaw:life.yaw,seated:true,seatOffset:life.seat.seatOffset,life};
let calls=0;
const skin=avatar.root.getObjectByName('outfit-baked'), original=skin.getVertexPosition;
skin.getVertexPosition=function(...args){calls++;return original.apply(this,args)};
for(let i=0;i<120;i++){life.t=i/60;avatar.update(opts)}
calls=0;
const times=[];
for(let i=0;i<360;i++){life.t=i/60;const t=performance.now();avatar.update(opts);times.push(performance.now()-t)}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({idleVisibleTriangles:triangles,frames:times.length,vertexCalls:calls,meanMs:times.reduce((a,b)=>a+b,0)/times.length,p50:times[180],p95:times[342]}));
