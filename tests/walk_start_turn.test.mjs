import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNav} from '../docs/fpv_nav.js';
import {findPath} from '../docs/fpv_path.js';
import {steerRoute,consumeRoute} from '../docs/fpv_route.js';
import {createBus} from '../docs/command_feedback.js';
import {cases} from '../tools/walk_start_probe.mjs';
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
test('rounded real route stays on the navigation grid and does not halt at every bend',()=>{
 let p={x:640,y:330},yaw=0,speed=0;
 const route=findPath(nav,p,nav.nearestFree({x:370,y:650}));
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
