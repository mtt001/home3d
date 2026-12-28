import test from 'node:test';
import assert from 'node:assert/strict';
import {createFetchCamera} from './fetch_camera.js';
import {createFetchRoute} from './fetch_route.js';
import {createPartitions} from './camera_occlusion.js';
import {createOperator} from './life_camera.js';

const p=(x,y,z)=>({x,y,z});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const owner={x:0,z:0,yaw:0,cx:0,cy:0};
const dogs=[{x:15,y:-80,heading:0}];
const dt=1/60,tan=Math.tan(73*Math.PI/360);
test('a lens in his collar cuts to the composed take on entry',()=>{
  const cam=createFetchCamera(),view={eye:p(0,170,0),aim:p(0,150,-1)};
  const setup={eye:p(180,180,180),aim:p(0,95,-25)};
  cam.tick(dt,view,setup,owner,dogs,tan,4/3,{fetchClear:()=>true});
  assert.ok(dist(view.eye,setup.eye)<1,'one cut to the composed position');
});
test('a lens inside the clearance margin can leave in the increasing-distance direction',()=>{
  const cam=createFetchCamera(),view={eye:p(2,180,180),aim:p(0,95,0)};
  const space={fetchClear:(x,y,z)=>x>=15,fetchClearance:(x,y,z)=>x};
  const setup={eye:p(200,180,180),aim:p(0,95,0)};
  let last=view.eye.x;
  for(let i=0;i<90;i++){
    cam.tick(dt,view,setup,owner,dogs,tan,4/3,space);
    assert.ok(view.eye.x>=last-1e-6,'never goes deeper');last=view.eye.x;
  }
  assert.ok(last>=15,'leaves the margin');
});
test('route search expands a bounded number of cells per frame',()=>{
  const space={fetchClear:(x,y,z,g=15)=>!(Math.abs(x)<10+g&&z<70+g&&z>-115-g)};
  const route=createFetchRoute(),eye=p(-90,110,0),goal=p(90,110,0),next=p(0,0,0);
  let moved=false;
  for(let i=0;i<60;i++){
    const routed=route.steer(space,eye,goal,next,dt);
    assert.ok(route.cells<=120,'cells '+route.cells);
    if(routed&&dist(eye,next)>1)moved=true;
    if(moved)break;
  }
  assert.ok(moved,'search finds a route');
});
test('partition distance is signed on both sides of a finite wall',()=>{
  const wall={x0:0,y0:0,x1:100,y1:0,t:12,h:280};
  const q=createPartitions({walls:[wall],openings:[],wallHeight:280});
  const op=createOperator({boxes:()=>[],between:q,inside:()=>true});op.fetchSpace();
  assert.ok(op.fetchClearance(50,150,0)<op.fetchClearance(50,150,4));
  assert.ok(op.fetchClearance(50,150,4)<op.fetchClearance(50,150,12));
  assert.ok(op.fetchClearance(130,150,0)>15);
});
test('after release the field of view returns at twelve degrees per second',()=>{
  const cam=createFetchCamera(),lens={fov:73,updateProjectionMatrix(){}};
  const view={eye:p(100,180,100),aim:p(0,95,0)};
  // A blocked dolly widens the lens while the subject moves away.
  const setup={eye:p(300,180,300),aim:p(0,95,0)};
  const space={fetchClear:(x,y,z)=>x<100.001};
  for(let i=0;i<120;i++)cam.tick(dt,view,setup,owner,[{x:900,y:-800}],tan,4/3,space);
  cam.film(0,{dogs:[]},null,owner,0,0,0,lens,view.aim,view.eye,view.aim);
  lens.fov=73+cam.extraFov;
  assert.ok(lens.fov>73,'fixture widens');
  const before=lens.fov;
  cam.release(lens,dt);
  assert.ok(before-lens.fov<=12*dt+1e-6&&lens.fov<before);
  for(let i=0;i<100;i++)cam.release(lens,dt);
  assert.equal(lens.fov,73);
});
test('after the take the lens glides home only through open air clear of him',()=>{
  const cam=createFetchCamera(),him=p(0,0,0),open={fetchSpace(){},fetchClear:()=>true};
  assert.ok(cam.openWay(open,p(200,150,0),p(150,150,150),him),'short and open');
  assert.ok(!cam.openWay(open,p(120,170,0),p(-120,170,10),him),'past his collar');
  assert.ok(!cam.openWay(open,p(200,150,0),p(200,150,400),him),'too far for a glide');
  assert.ok(!cam.openWay({fetchSpace(){},fetchClear:x=>x>180},p(200,150,0),p(150,150,150),him),'a wall on the way');
});
test('the end of the take is reported once and never holds the lens',()=>{
  const cam=createFetchCamera(),lens={fov:73,updateProjectionMatrix(){}},v={eye:p(100,180,100),aim:p(0,95,0)};
  cam.film(0,{dogs:[]},null,owner,0,0,0,lens,v.aim,v.eye,v.aim);
  cam.tick(dt,v,{eye:p(150,180,100),aim:p(0,95,0)},owner,dogs,tan,4/3);
  assert.equal(cam.release(lens,dt),true);
  assert.equal(cam.release(lens,dt),false);
  assert.equal(cam.returnView,undefined);
});
test('the Christmas tree is a solid for the take',()=>{
  const op=createOperator({boxes:()=>[],standing:()=>[{min:p(100,0,100),max:p(160,178,160)}],between:Object.assign(()=>0,{slabs:[]}),inside:()=>true});
  op.fetchSpace();
  assert.ok(!op.fetchClear(130,150,130)&&!op.fetchClear(170,150,130)&&op.fetchClear(190,150,130));
});
test('a rear lens swings around his body to reach the front view',()=>{
  const cam=createFetchCamera(),view={eye:p(-180,170,0),aim:p(0,100,0)};
  const setup={eye:p(180,170,0),aim:p(0,100,0)};
  for(let i=0;i<500;i++){
    cam.tick(dt,view,setup,owner,[{x:0,y:0}],tan,4/3);
    assert.ok(Math.hypot(view.eye.x,view.eye.z)>=120,'lens crossed his body');
  }
});
