import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coreFlights,stairRoute,resolveCore} from './building_core.js';
import {createCoreNav,createLift} from './world_core_nav.js';
import {createCoreFollowers,carryPassenger,coreCamera,liftDogPassenger} from './world_core_follow.js';
const c=resolveCore(JSON.parse(readFileSync(new URL('./model.json',import.meta.url))).buildingCore);
function simulation(){
  const nav=createCoreNav(c),lift=createLift(c),dt=.05;
  let p={x:985,z:602,y:0},door=0;
  const followers=createCoreFollowers(nav,[{x:1000,z:625,y:0},{x:1035,z:650,y:0}]);followers.reset(p);
  function tick(dx=0,dz=0){
    const before=lift.state;
    const threshold=q=>q.z>239&&q.z<355&&Math.abs(q.x-1157)<25&&Math.abs(q.y-c.floorHeights[before.floor])<35;
    lift.update(dt,threshold(p)||followers.dogs.some(d=>threshold(d.point)));
    const after=lift.state;
    if(after.height!==before.height){
      p=carryPassenger(p,c,before,after);
      followers.dogs.forEach(d=>d.point=carryPassenger(d.point,c,before,after));followers.reset(p);
    }
    const nearDoor=q=>Math.abs(q.y-c.floorHeights[0])<70&&Math.hypot(q.x-1100,q.z-c.lobby.north)<180;
    door+=((nearDoor(p)||followers.dogs.some(d=>nearDoor(d.point))?1:0)-door)*(1-Math.exp(-dt*8));
    const state={...after,entryOpen:true,lobbyOpen:door>.92};
    if(!state.moving){p=nav.move(p,dx,dz,state);followers.update(p,dt,state);}
  }
  function ticks(n){for(let i=0;i<n;i++)tick();}
  function walk(x,z){
    const dx=x-p.x,dz=z-p.z,len=Math.hypot(dx,dz),n=Math.round(len/7.75);
    for(let i=0;i<n;i++)tick(dx/(len||1)*7.75,dz/(len||1)*7.75);
    assert.ok(Math.hypot(p.x-x,p.z-z)<12,JSON.stringify({p,x,z}));
  }
  const close=()=>followers.dogs.forEach(d=>assert.ok(Math.hypot(d.point.x-p.x,d.point.z-p.z)<90,JSON.stringify({p,d})));
  const ready=()=>followers.dogs.every(d=>d.point.x>1187&&d.point.x<1304&&d.point.z>301&&d.point.z<383);
  return {walk,ticks,lift,followers,close,ready,nav,get p(){return p;}};
}
test('50ms direct lift approach, ride down and up, exit and return',()=>{
  const a=simulation();
  a.walk(1080,342);a.ticks(18);a.lift.request(3);a.ticks(18);
  a.walk(1080,342);a.walk(1247,342);a.ticks(50);a.close();assert.ok(a.ready(),JSON.stringify(a.followers.dogs));
  assert.equal(a.lift.request(0),true);a.ticks(145);
  assert.equal(a.p.y,-1020);
  assert.ok(a.followers.dogs.every(d=>d.point.y===-1020));
  a.walk(1080,342);a.walk(1032,440);a.ticks(50);a.close();
  a.walk(1080,342);a.walk(1247,342);a.ticks(50);assert.ok(a.ready(),JSON.stringify(a.followers.dogs));
  a.lift.request(3);a.ticks(145);assert.equal(a.p.y,0);
  assert.ok(a.followers.dogs.every(d=>d.point.y===0));
  a.walk(1080,342);a.walk(985,602);a.ticks(50);a.close();
  const [d,e]=a.followers.dogs;
  assert.ok(Math.hypot(d.point.x-e.point.x,d.point.z-e.point.z)>20);
});
test('50ms stairs to street and back with both dogs through ground door',()=>{
  const a=simulation();
  a.walk(1000,212);
  for(let i=3;i>0;i--){
    const start=coreFlights(i-1)[0].xStart;
    const route=i===1?stairRoute(0).slice(0,-1).reverse().map(([x,,z])=>[x,z]):[[1000,30],[1270,30],[1270,145],[start,145],[1000,212]];
    for(const pt of route)a.walk(...pt);
    a.ticks(25);
  }
  for(const pt of [[1248,-312],[1100,-312],[1100,-270]])a.walk(...pt);
  a.ticks(16);a.walk(1100,-1100);a.ticks(24);a.walk(-250,-1115);a.ticks(100);a.close();
  const [first,second]=a.followers.dogs;
  assert.equal(first.point.y,c.lobby.grade);assert.equal(second.point.y,c.lobby.grade);
  assert.ok(Math.abs(first.point.z-second.point.z)>40);
  for(const [x,z] of [[1100,-1100],[1100,-270],[1100,-312],[1248,-312]])a.walk(x,z);
  for(let i=0;i<3;i++){
    const start=coreFlights(i)[0].xStart;
    const route=i===0?stairRoute(0).map(([x,,z])=>[x,z]):[[start,145],[1270,145],[1270,30],[start,30],[1000,212]];
    for(const pt of route)a.walk(...pt);
  }
  a.ticks(60);a.close();
});
test('camera falls back to eye level when the wall shortens the arm',()=>{
  const nav=createCoreNav(c),state={floor:3,height:0,open:1,entryOpen:true,lobbyOpen:true};
  assert.equal(coreCamera(nav,{x:975,z:480,y:0},Math.PI/2,state).eye,true);
});

test('open space keeps a forward-facing rear row while walking and resting',()=>{
  const plane={move:(p,dx,dz)=>({...p,x:p.x+dx,z:p.z+dz})};
  const f=createCoreFollowers(plane,[{x:-35,z:38,y:0},{x:35,z:38,y:0}]);
  let p={x:0,z:0,y:0};f.reset(p);
  for(let i=0;i<100;i++){p={...p,z:p.z-5};f.update(p,.05,{},0);}
  const [a,b]=f.dogs;
  assert.ok(Math.abs(a.point.x-b.point.x)>65);
  for(let i=0;i<50;i++)f.update(p,.05,{},0);
  for(const d of f.dogs){
    assert.ok(Math.abs(d.point.z-(p.z+38))<2,JSON.stringify(d));
    assert.ok(Math.abs(d.heading+Math.PI/2)<.01,JSON.stringify(d));
  }
  assert.ok(Math.abs(a.point.x-b.point.x)>65);
});

test('a narrow passage falls back to the recorded centerline',()=>{
  const corridor={move:(p,dx,dz)=>({...p,x:Math.max(-12,Math.min(12,p.x+dx)),z:p.z+dz})};
  const f=createCoreFollowers(corridor,[{x:0,z:35,y:0},{x:0,z:70,y:0}]);
  let p={x:0,z:0,y:0};f.reset(p);
  for(let i=0;i<100;i++){p={...p,z:p.z-5};f.update(p,.05,{},0);}
  assert.ok(f.dogs.every(d=>Math.abs(d.point.x)<=12));
  assert.ok(f.dogs[1].point.z>f.dogs[0].point.z+20);
});

test('lift dogs use cabin bounds and settle clear of the threshold',()=>{
  const state={floor:3,height:0,open:1,entryOpen:true,lobbyOpen:true};
  assert.equal(liftDogPassenger({x:1247,z:342,y:0},c,0),true);
  assert.equal(liftDogPassenger({x:1247,z:342,y:-1020},c,0),false);
  assert.equal(liftDogPassenger({x:1170,z:342,y:0},c,0),false);
  const nav=createCoreNav(c);
  const f=createCoreFollowers(nav,[{x:1247,z:263,y:0},{x:1247,z:331,y:0}],c);
  const p={x:1247,z:342,y:0};f.reset(p);
  for(let i=0;i<100;i++)f.update(p,.05,state,0);
  for(const d of f.dogs){
    assert.ok(d.point.x>c.lift.x0+30,JSON.stringify(d));
    assert.ok(d.point.x>c.lift.x0+13&&d.point.x<c.lift.x1-13);
    assert.equal(d.point.y,state.height);
  }
  assert.ok(Math.hypot(f.dogs[0].point.x-f.dogs[1].point.x,f.dogs[0].point.z-f.dogs[1].point.z)>60);
});
