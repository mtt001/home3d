import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNav} from '../docs/fpv_nav.js';
import {findPath} from '../docs/fpv_path.js';
import {steerRoute,consumeRoute,goRound} from '../docs/fpv_route.js';
import {approach} from '../docs/life_transition.js';
import {createBus} from '../docs/command_feedback.js';
import {cases,run} from '../tools/walk_start_probe.mjs';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
test('ordinary starts transfer weight into a step before completing a quarter turn',()=>{
 const p={x:640,y:330},route=findPath(nav,p,{x:720,y:330});
 let yaw=0,facing=0,speed=0,first=Infinity;
 for(let i=0;i<60;i++){
  const s=steerRoute(p,route,{yaw,facing,speed,dt:1/60,nav});
  if(s.distance>0){first=i/60;break;}
  facing+=Math.max(-2.38/60,Math.min(2.38/60,s.bodyYaw-facing));
  yaw=s.yaw;speed=s.speed;
 }
 assert.ok(first<=.4,'first movement at '+first);
});

test('floor sweeps remain clear at multiple frame rates and stop interrupts immediately',()=>{
 for(const hz of [15,30,60])for(const [name,start,goal,initial] of cases){
  let p={...start},yaw=initial,facing=initial,speed=0;
  const route=findPath(nav,p,goal),bus=createBus();
  assert.ok(route.length,name);
  const ticket=bus('walk','walk',t=>{t.stop=()=>{route.length=0;};});
  for(let i=0;i<hz*40&&route.length;i++){
   const step=steerRoute(p,route,{yaw,facing,speed,dt:1/hz,nav,brakeAtEnd:true});
   const q=consumeRoute(p,route,step.distance);
   assert.ok(nav.clearsFurniture(p,q),name);
   const n=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/1));
   for(let j=0;j<=n;j++)assert.ok(nav.free(p.x+(q.x-p.x)*j/n,p.y+(q.y-p.y)*j/n),name);
   p=q;yaw=step.yaw;
   facing+=Math.max(-2.38/hz,Math.min(2.38/hz,step.bodyYaw-facing));speed=step.speed;
   if(i===Math.floor(hz/2)){
    bus.cancelAll();assert.equal(ticket.state,'cancel');assert.equal(route.length,0);
   }
  }
  assert.equal(route.length,0,name);
 }
});

test('all five uninterrupted floor routes finish on the same clear grid',()=>{
 for(const hz of [15,30,60])for(const [name,start,goal,initial] of cases){
  let p={...start},yaw=initial,facing=initial,speed=0;
  const route=findPath(nav,p,goal),end=route.at(-1);
  for(let i=0;i<hz*40&&route.length;i++){
   const s=steerRoute(p,route,{yaw,facing,speed,dt:1/hz,nav,brakeAtEnd:true});
   const q=consumeRoute(p,route,s.distance);
   assert.ok(nav.clearsFurniture(p,q),name);
   for(let j=0;j<=10;j++)assert.ok(nav.free(p.x+(q.x-p.x)*j/10,p.y+(q.y-p.y)*j/10),name);
   p=q;yaw=s.yaw;speed=s.speed;
   facing+=Math.max(-2.38/hz,Math.min(2.38/hz,s.bodyYaw-facing));
  }
  assert.equal(route.length,0,name);
  assert.ok(Math.hypot(p.x-end.x,p.y-end.y)<.01,name);
 }
});

test('real 30 Hz rig routes retain sole support and pin the rolling contact point',async()=>{
 const results=await run();
 for(const r of results){
  assert.ok(r.complete,r.name);
  assert.equal(r.soleFlight,0,r.name+' double flight');
  assert.equal(r.soleBelow,0,r.name+' floor penetration');
  assert.ok(r.maxAnchorSlipPerFrame<=.25,r.name+' rolling contact slip '+r.maxAnchorSlipPerFrame+' cm/frame');
  assert.equal(r.stops,0,r.name+' interior halt');
 }
});

test('Life approach endpoints and final alignment survive steering and dog detours',()=>{
 const start={x:640,y:330},goal={x:280,y:600};
 const route=approach(nav,start,findPath(nav,start,goal),Math.PI,false);
 const tail=route.slice(-12);
 steerRoute(start,route,{yaw:0,facing:0,speed:0,dt:1/30,nav,preservePath:true,maxSpeed:139});
 assert.deepEqual(route.slice(-12),tail);
 const detour=findPath(nav,start,{x:800,y:330});
 assert.ok(goRound(start,detour,{id:'test',x:720,y:330,heading:0},nav.free));
 const original=detour.slice();
 const s=steerRoute(start,detour,{yaw:Math.PI/2,facing:Math.PI/2,speed:100,dt:1/30,nav,stride:.5});
 assert.deepEqual(detour.slice(),original);
 const q=consumeRoute(start,detour,s.distance);
 assert.ok(nav.free(q.x,q.y)&&nav.clearsFurniture(start,q));
});
test('rounded real route stays on the navigation grid and does not halt at every bend',()=>{
 let p={x:640,y:330},yaw=0,speed=0;
 const route=findPath(nav,p,{x:280,y:600});
 let moving=false,halts=0;
 for(let i=0;i<2400&&route.length;i++){
  const s=steerRoute(p,route,{yaw,facing:yaw,speed,dt:1/60,nav,brakeAtEnd:true});
  const q=consumeRoute(p,route,s.distance);
  assert.ok(nav.free(q.x,q.y));
  assert.ok(nav.clearsFurniture(p,q));
  const d=Math.hypot(q.x-p.x,q.y-p.y);
  if(moving&&d<1e-6&&route.length)halts++;
  moving ||= d>1e-6;
  p=q;yaw=s.bodyYaw;speed=s.speed;
 }
 assert.equal(route.length,0);
 assert.equal(halts,0);
});
