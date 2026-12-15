import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCoreNav,createLift} from './world_core_nav.js';
const c=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))).buildingCore;
const nav=createCoreNav(c);
const open={floor:3,height:0,open:1,moving:false,entryOpen:true,lobbyOpen:true};
function walk(p,points,state=open){
  for(const [x,z] of points){
    p=nav.move(p,x-p.x,z-p.z,state);
    assert.ok(Math.hypot(p.x-x,p.z-z)<1, 'blocked at '+JSON.stringify({p,x,z}));
  }
  return p;
}
test('stairs connect every floor in both directions',()=>{
  let p={x:1270,z:500,y:0};
  for(let i=3;i>0;i--){
    p=walk(p,[[1270,400],[1270,50],[1170,50],[1170,400],[1170,500]]);
    assert.equal(p.y,c.floorHeights[i-1]);
  }
  for(let i=0;i<3;i++){
    p=walk(p,[[1170,400],[1170,50],[1270,50],[1270,400],[1270,500]]);
    assert.equal(p.y,c.floorHeights[i+1]);
  }
});
test('ground lobby connects to street and back; closed doors block',()=>{
  let p={x:1000,z:602,y:-1020};
  p=walk(p,[[875,602],[875,-260],[1100,-260]]);
  const blocked=nav.move(p,0,-200,{...open,lobbyOpen:false});
  assert.ok(blocked.z>-340);
  p=walk(p,[[1100,-490],[1100,-850],[1100,-490],[1100,-260],[875,-260],[875,602],[1000,602]]);
  assert.equal(p.y,-1020);
});
test('lift doors block entry until aligned and open',()=>{
  const p={x:1032,z:250,y:0};
  assert.ok(nav.move(p,0,-150,{...open,open:0}).z>200);
  assert.ok(nav.move(p,0,-150,{...open,floor:2}).z>200);
  assert.ok(Math.abs(walk(p,[[1032,100]]).z-100)<1e-6);
});
test('lift closes before travel, carries continuous height, returns and holds threshold',()=>{
  const lift=createLift(c);
  assert.equal(lift.request(0),true);
  for(let i=0;i<10;i++)lift.update(.1);
  assert.equal(lift.state.moving,true);
  assert.ok(lift.state.height<0 && lift.state.height>-1020);
  for(let i=0;i<100;i++)lift.update(.1);
  assert.equal(lift.state.height,-1020);
  assert.equal(lift.state.open,1);
  lift.request(3);
  for(let i=0;i<10;i++)lift.update(.1,true);
  assert.equal(lift.state.height,-1020);
  for(let i=0;i<100;i++)lift.update(.1);
  assert.equal(lift.state.height,0);
  assert.equal(lift.state.open,1);
  assert.equal(lift.request(8),false);
});

test('courtyard reaches the west street through the gate and avoids the ramp and office',()=>{
  let p={x:1100,z:-850,y:c.lobby.grade};
  p=walk(p,[[450,-850],[450,-1115],[-250,-1115]]);
  assert.equal(p.y,c.lobby.grade);
  p=walk(p,[[450,-1115],[450,-850],[1100,-850]]);
  const curb=nav.move({x:-250,z:-850,y:c.lobby.grade},300,0,open);
  assert.ok(curb.x < -104);
  const ramp=nav.move({x:1100,z:-1250,y:c.lobby.grade},0,-200,open);
  assert.ok(ramp.z>=-1305);
  assert.equal(nav.free(110,c.lobby.grade===0?0:-855,c.lobby.grade,open),false);
});
test('street anchor matches the hike home and the gate is west of the curb',()=>{
  const hike=readFileSync(new URL('./hike.html',import.meta.url),'utf8');
  const home=JSON.parse(hike.match(/const RT=({.*?});/)[1]).home;
  assert.deepEqual(c.outdoor.home,home);
  assert.ok(c.outdoor.homePlan[0]<-94);
  assert.ok(c.outdoor.gateZ>-1320&&c.outdoor.gateZ<-910);
});
