import test from 'node:test';
import assert from 'node:assert/strict';
import {createDogSocial} from './dog_social.js';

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
