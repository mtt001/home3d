import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createNav} from './fpv_nav.js';
import * as R from './fpv_route.js';
const {consumeRoute}=R,goRound=(...a)=>R.goRound(...a);

const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
// Legs and feet (-10 to 16 cm along his way, 12 cm half width) against a dog's body line.
function overlap(o,yaw,d){
  let best=Infinity;
  for(let u=-10;u<=16;u+=1)for(let v=-19;v<=19;v+=1)best=Math.min(best,
    Math.hypot(o.x+u*Math.sin(yaw)-d.x-v*Math.cos(d.heading),o.y-u*Math.cos(yaw)-d.y-v*Math.sin(d.heading)));
  return 23-best;
}
// 瑪吉 is sent to lie on the straight line he is about to walk, then he walks it.
function walkThrough(dogAt){
  const m=model(),brain=makeDogBrain(m,m.furniture),nav=createNav(m,()=>m.furniture),owner={x:640,y:320,yaw:Math.PI/2};
  brain.setLivingRoom({hour:14});
  assert.ok(brain.playMove(brain.poses[0].id,dogAt,95,{}));
  assert.ok(brain.playMove(brain.poses[1].id,{x:240,y:600},95,{}));
  for(let i=0;i<300;i++)brain.update(.1);
  const dog=brain.poses[0],start={x:dog.x,y:dog.y};
  assert.ok(Math.hypot(start.x-dogAt.x,start.y-dogAt.y)<25,'she is on his way');
  const route=[];for(let x=644;x<=900;x+=4)route.push({x,y:320});
  brain.setLivingRoom({hour:14,owner,ownerPath:route});
  let point={x:640,y:320},deepest=0,jump=0,last={...start},t=0;
  while(route.length&&t<6){
    Object.assign(owner,point);
    const d=brain.update(1/30)[0];
    point=consumeRoute(point,route,139/30*(brain.ownerStride??1));t+=1/30;
    deepest=Math.max(deepest,overlap(point,owner.yaw,d));
    jump=Math.max(jump,Math.hypot(d.x-last.x,d.y-last.y));last={x:d.x,y:d.y};
    assert.ok(nav.free(d.x,d.y),'she stays on open floor at '+d.x.toFixed()+','+d.y.toFixed());
  }
  return {deepest,jump,t,moved:Math.hypot(last.x-start.x,last.y-start.y),arrived:!route.length};
}
test('a dog on his way gets up and steps aside, and he is at most a second later',()=>{
  const r=walkThrough({x:780,y:320});
  assert.ok(r.arrived,'he gets there');
  assert.ok(r.t<=260/139+1,'arrival '+r.t.toFixed(2)+' s');
  assert.ok(r.moved>20,'she stepped '+r.moved.toFixed()+' cm');
  assert.ok(r.deepest<2,'deepest overlap '+r.deepest.toFixed(1)+' cm');
  assert.ok(r.jump<=85/30+.1,'steps, no slide: '+r.jump.toFixed(1)+' cm in a frame');
});
test('a dog at his feet: he waits a moment, never longer than a second',()=>{
  const r=walkThrough({x:680,y:320});
  assert.ok(r.arrived&&r.t<=260/139+1,'arrival '+r.t.toFixed(2)+' s');
});
// The wake scene as it leaves them: she is beside him, he sets off the other way.
function placed(at,yaw,to){
  const m=model(),brain=makeDogBrain(m,m.furniture),owner={x:640,y:320,yaw};
  brain.setLivingRoom({hour:14});
  assert.ok(brain.playMove(brain.poses[0].id,at,95,{}));
  assert.ok(brain.playMove(brain.poses[1].id,{x:240,y:600},95,{}));
  for(let i=0;i<300;i++)brain.update(.1);
  const start={x:brain.poses[0].x,y:brain.poses[0].y},route=[];
  for(let k=4;k<=240;k+=4)route.push({x:640+to*k,y:320});
  brain.setLivingRoom({hour:14,owner,ownerPath:route});
  for(let i=0;i<30;i++)brain.update(1/30);
  return {brain,start,dog:brain.poses[0]};
}
test('a dog he only walks away from stays where she is',()=>{
  const {dog,start}=placed({x:620,y:340},Math.PI/2,1);
  assert.ok(Math.hypot(dog.x-start.x,dog.y-start.y)<1,'she stays put');
});
test('he waits for a dog he is still clear of, not for one already against his legs',()=>{
  assert.equal(makeFirst({x:660,y:320}),1,'standing still would keep them together');
  assert.ok(makeFirst({x:700,y:320})<1,'clear of her, he eases off');
});
function makeFirst(at){
  const m=model(),brain=makeDogBrain(m,m.furniture),owner={x:640,y:320,yaw:Math.PI/2};
  brain.setLivingRoom({hour:14});
  brain.playMove(brain.poses[0].id,at,95,{});brain.playMove(brain.poses[1].id,{x:240,y:600},95,{});
  for(let i=0;i<300;i++)brain.update(.1);
  const route=[];for(let x=644;x<=880;x+=4)route.push({x,y:320});
  brain.setLivingRoom({hour:14,owner,ownerPath:route});
  brain.update(1/30);
  return brain.ownerStride;
}
test('a dog called to him stays put, even with him walking at her',()=>{
  const m=model(),brain=makeDogBrain(m,m.furniture),owner={x:640,y:320,yaw:Math.PI/2};
  brain.setLivingRoom({hour:14});
  assert.ok(brain.playMove(brain.poses[0].id,{x:720,y:320},95,{come:true}));
  for(let i=0;i<300;i++)brain.update(.1);
  const start={x:brain.poses[0].x,y:brain.poses[0].y},route=[];
  for(let x=644;x<=880;x+=4)route.push({x,y:320});
  brain.setLivingRoom({hour:14,owner,ownerPath:route});
  for(let i=0;i<30;i++)brain.update(1/30);
  assert.ok(Math.hypot(brain.poses[0].x-start.x,brain.poses[0].y-start.y)<1);
});
test('he walks round a dog that is eating, in one smooth bend',()=>{
  const point={x:640,y:320},route=[];for(let x=644;x<=900;x+=4)route.push({x,y:320});
  const dog={id:'d',x:780,y:322,heading:Math.PI/2},gap=p=>Math.hypot(p.x-dog.x,p.y-dog.y-Math.max(-19,Math.min(19,p.y-dog.y)));
  assert.ok(goRound(point,route,dog,()=>true));
  assert.ok(route.every(p=>gap(p)>=22.9),'clear of her');
  assert.deepEqual(route.at(-1),{x:900,y:320});
  assert.equal(goRound(point,route,dog,()=>true),false,'once per dog');
});

// He stands at the table, 瑪吉 against his legs with 莎拉 across her way out (seed 521, 93–107 s):
// 莎拉 was sent 40 cm to and fro every 2 s.
test('a dog asked twice to make room for her mate is left alone for ten seconds',()=>{
  const m=model(),owner={x:760,y:160,yaw:-Math.PI/2},at=[[740,160,2.21],[760,215,-1.57]];
  m.furniture.filter(f=>f.category==='dog').forEach((f,i)=>Object.assign(f,{x:at[i][0],y:at[i][1],angle:at[i][2]}));
  const brain=makeDogBrain(m,m.furniture,{seed:521,storage:null});
  brain.setLivingRoom({hour:14,owner,ownerActivity:{id:'wipe',afoot:true,...owner,t:1,weight:1}});
  const moves=[];let was={...brain.poses[1]},going=false;
  for(let i=0;i<25*30;i++){
    const p=brain.update(1/30)[1],moving=Math.hypot(p.x-was.x,p.y-was.y)>.1;
    if(moving&&!going)moves.push(+(i/30).toFixed(1));
    going=moving;was={...p};
  }
  // Two asks, then one walk of her own; she set off five times in ten seconds before.
  assert.ok(moves.filter(t=>t<10).length<=3,'sent to and fro: '+moves.join());
});
