import test from 'node:test';
import assert from 'node:assert/strict';
import {createDogSocial,createCompanionPlanner} from './dog_social.js';

// Film 12/29: 瑪吉 was on her way to the bowl as 莎拉 was called, and ate in the next room while he petted her.
test('on her way to the bowl a dog stops for the call of the other one, and joins when that one has come',()=>{
  const dog=(id,x)=>({item:{id,x,y:0,angle:0},clock:0,path:[],pathIndex:0,state:'stand',speed:0});
  const a=dog('狗-1',600), b=dog('狗-2',500), owner={x:0,y:0};
  a.path=[{x:700,y:0}];a.nextAction='eat';a.state='walk';
  const social=createDogSocial([a,b],()=>({goal:{x:90,y:0},path:[{x:90,y:0}]}),
    (d,goal,state,heading,path)=>{d.path=path;d.pathIndex=0;d.goal=goal;return true;},()=>{},null,[]);
  const room={hour:14,owner};
  social.call(owner,'狗-2');
  social.tick(.1,room,false);
  assert.equal(a.nextAction,null);assert.equal(a.path.length,0,'she does not walk on to the bowl');
  assert.equal(a.waitDog,undefined);
  b.item.x=60;a.clock=3;
  social.tick(.1,room,false);
  assert.ok(a.waitDog,'she joins them');assert.equal(a.nextAction,'waitDog');
});
test('a dog already eating is not called away from her bowl',()=>{
  const dog=(id,x)=>({item:{id,x,y:0,angle:0},clock:0,path:[],pathIndex:0,state:'stand',speed:0});
  const a=dog('狗-1',600), b=dog('狗-2',500), owner={x:0,y:0};
  a.state='eat';a.nextAction='eat';
  const social=createDogSocial([a,b],()=>null,()=>true,()=>{},null,[]);
  social.call(owner,'狗-2');social.tick(.1,{hour:14,owner},false);
  assert.equal(a.state,'eat');assert.equal(a.nextAction,'eat');
});
test('no free place to wait at once: she stops all the same and asks again',()=>{
  const dog=(id,x)=>({item:{id,x,y:0,angle:0},clock:0,path:[],pathIndex:0,state:'stand',speed:0});
  const a=dog('狗-1',600), b=dog('狗-2',50), owner={x:0,y:0};let free=false;
  a.path=[{x:700,y:0}];a.nextAction='eat';a.state='walk';
  const social=createDogSocial([a,b],()=>free?{goal:{x:90,y:0},path:[{x:90,y:0}]}:null,
    (d,goal,state,heading,path)=>{d.path=path;d.pathIndex=0;d.goal=goal;return true;},()=>{},null,[]);
  social.call(owner,'狗-2');social.tick(.1,{hour:14,owner},false);
  assert.equal(a.nextAction,null);assert.equal(a.path.length,0);
  free=true;a.clock=2.5;social.tick(.1,{hour:14,owner},false);
  assert.equal(a.nextAction,'waitDog');
});

// Film 12/29: 瑪吉 had stopped in the next room, got no place to wait and wandered off after six seconds.
test('from the next room she is given a place by him, for a call but not for a pastime, and not from far away',()=>{
  const square=(x0,x1)=>[{x:x0,y:0},{x:x1,y:0},{x:x1,y:400},{x:x0,y:400}];
  const inside=(x,y,p)=>x>=p[0].x&&x<=p[1].x&&y>=p[0].y&&y<=p[2].y;
  const nav={minX:20,minY:20,cols:49,active:[],rooms:[{name:'客廳',points:square(0,500)},{name:'廚房',points:square(500,1000)}],
    components:[Array.from({length:49*19},(_,i)=>i)]};
  const near=(px,py,ax,ay,bx,by)=>{const l=(bx-ax)**2+(by-ay)**2||1,t=Math.max(0,Math.min(1,((px-ax)*(bx-ax)+(py-ay)*(by-ay))/l));
    return Math.hypot(px-ax-t*(bx-ax),py-ay-t*(by-ay));};
  const a={item:{id:'狗-1',x:700,y:200}}, b={item:{id:'狗-2',x:300,y:200}}, owner={x:240,y:200};let detour=0;
  const plan=createCompanionPlanner([a,b],()=>nav,(from,to)=>detour?[{x:from.x+detour,y:from.y},to]:[to],inside,near,20);
  const got=plan(a,owner,b.item,false,()=>.5);
  assert.ok(got&&got.goal.x<500,'a place in his room');
  assert.equal(plan(a,owner,null,true,()=>.5),null,'he only watches television');
  detour=900;assert.equal(plan(a,owner,b.item,false,()=>.5),null,'too long a way');
});
