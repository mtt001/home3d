import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPartitions} from './camera_occlusion.js';
import {createOperator} from './life_camera.js';
import {createFetchCamera} from './fetch_camera.js';
import {createFetchRoute} from './fetch_route.js';
import {createDogPlay} from './dog_play.js';
import {makeDogBrain} from './dog_brain.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
function inRoom(x,y,r){
  let inside=false;const p=r.points;
  for(let i=0,j=p.length-1;i<p.length;j=i++)
    if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])inside=!inside;
  return inside;
}
const cx=435,cy=308,between=createPartitions(model,cx,cy);
const inside=(x,z)=>model.rooms.some(r=>inRoom(x+cx,z+cy,r));
// Conservative plan boxes for tall furniture. The live page uses its actual
// rendered furniture boxes, including cabinets and moving doors.
const furniture=model.furniture.map(f=>{
  const c=Math.abs(Math.cos(f.angle||0)),s=Math.abs(Math.sin(f.angle||0));
  const x=f.x-cx,z=f.y-cy,dx=(f.w*c+f.d*s)/2,dz=(f.w*s+f.d*c)/2,y=f.elev||0;
  return {min:{x:x-dx,y,z:z-dz},max:{x:x+dx,y:y+f.h,z:z+dz}};
});
const point=(x,y,z)=>({x,y,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const direction=v=>{const x=v.aim.x-v.eye.x,y=v.aim.y-v.eye.y,z=v.aim.z-v.eye.z,n=Math.hypot(x,y,z);return point(x/n,y/n,z/n);};
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.x*b.x+a.y*b.y+a.z*b.z)))*180/Math.PI;
const copy=v=>({eye:{...v.eye},aim:{...v.aim}});
const dt=1/60,tan=Math.tan(73*Math.PI/360);

test('fetch lens clears finite partitions and tall furniture by 15 cm',()=>{
  const op=createOperator({boxes:()=>[
    {min:point(50,0,0),max:point(80,180,30)},
    {min:point(-80,0,0),max:point(-50,80,30)}
  ],between,inside:()=>true});
  op.fetchSpace();
  assert.equal(op.fetchClear(40,100,15),false);
  assert.equal(op.fetchClear(30,100,15),true);
  assert.equal(op.fetchClear(-65,75,15),true,'low furniture may fade');
  const wall=model.walls[0],x=(wall.x0+wall.x1)/2-cx,z=(wall.y0+wall.y1)/2-cy;
  assert.equal(between.near(x,120,z,15),true);
  assert.equal(between.near(x-40,120,z,15),false);
  assert.equal(op.fetchClear(x,120,z),false);
});

test('sixteen room takes stay inside, clear of walls, and move continuously',()=>{
  let games=0,frames=0,maxStep=0,maxTurn=0;
  for(const [x,y] of [[840,340],[760,250],[700,300],[850,260]])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const brain=makeDogBrain(model,model.furniture),game=createDogPlay();
    const owner={x,y,yaw};if(!game.start(brain,owner,'fetch',()=>true,''))continue;
    games++;
    const op=createOperator({boxes:()=>furniture,between,inside});op.fetchSpace();
    const cam=createFetchCamera(),a=yaw+Math.PI;
    let view=null;
    for(const rad of [200,170,130,100,75,50]){
      const ex=x-cx+Math.sin(a)*rad,ez=y-cy-Math.cos(a)*rad;
      if(op.fetchClear(ex,180,ez)){view={eye:point(ex,180,ez),aim:point(x-cx,110,y-cy)};break;}
    }
    assert.ok(view,'safe starting lens '+[x,y,yaw]);
    let prev=null;
    for(let i=0;i<1200;i++){
      brain.update(dt);game.tick(dt,brain,owner,true);if(!game.phase)break;
      assert.ok(cam.update(dt,{dogs:game.fetchSpots??game.participants,liveDogs:game.participants},op,
        {x:x-cx,z:y-cy},yaw,cx,cy,view.eye,view.aim,view.eye,view.aim,tan,4/3));
      assert.ok(op.fetchClear(view.eye.x,view.eye.y,view.eye.z),'lens in solid '+[x,y,yaw,i]);
      assert.ok(cam.extraFov>=0&&cam.extraFov<=12);
      if(prev){
        maxStep=Math.max(maxStep,distance(view.eye,prev.eye));
        maxTurn=Math.max(maxTurn,angle(direction(view),direction(prev)));
      }
      prev=copy(view);frames++;
    }
  }
  assert.equal(games,16);
  assert.ok(maxStep<=2.00001,'step '+maxStep);
  assert.ok(maxTurn<=.75001,'turn '+maxTurn);
  console.log({games,frames,maxStep,maxTurn});
});

test('a blocked dolly routes around a partition without crossing it',()=>{
  const space={fetchClear:(x,y,z,gap=15)=>!(Math.abs(x)<10+gap&&z<70+gap&&z>-115-gap)};
  const route=createFetchRoute(),eye=point(-90,110,0),goal=point(90,110,0),next=point(0,0,0);
  let steps=0;
  for(;steps<1500;steps++){
    const routed=route.steer(space,eye,goal,next,dt),target=routed?next:goal;
    const dx=target.x-eye.x,dz=target.z-eye.z,d=Math.hypot(dx,dz);
    if(d<2)break;
    eye.x+=dx/d*2;eye.z+=dz/d*2;
    assert.ok(space.fetchClear(eye.x,eye.y,eye.z),'crossed the partition');
  }
  assert.ok(steps<1500,'route did not reach the other side');
});

test('a viewless start retries at most twice a second and reset discards the old take',()=>{
  const op=createOperator({boxes:()=>[],between,inside});
  const cam=createFetchCamera();let calls=0;
  op.fetchShot=()=>{calls++;return null;};
  const owner={x:840-cx,z:340-cy},dogs=[{x:850,y:350,heading:0}];
  const view={eye:point(owner.x,180,owner.z+100),aim:point(owner.x,110,owner.z)};
  const start=copy(view);
  for(let i=0;i<120;i++)assert.ok(cam.update(dt,{dogs},op,owner,0,cx,cy,view.eye,view.aim,view.eye,view.aim,tan,4/3));
  assert.ok(distance(view.eye,start.eye)>40,'a viewless lens eases around him');
  assert.ok(calls<=4&&calls>=3,'retry count '+calls);
  cam.reset();assert.equal(cam.extraFov,0);
  const fresh={eye:point(owner.x+100,180,owner.z),aim:point(owner.x,110,owner.z)};
  const before=copy(fresh);
  assert.ok(cam.update(dt,{dogs},op,owner,0,cx,cy,fresh.eye,fresh.aim,fresh.eye,fresh.aim,tan,4/3));
  assert.ok(distance(fresh.eye,before.eye)<=.1,'new take starts at current lens');
  assert.ok(angle(direction(fresh),direction(before))<=.75001);
});

test('first person and exit both clear the fetch take and restore the lens',()=>{
  const src=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  assert.match(src,/resetFetchCamera\(\); \/\/ First person owns the lens/);
  assert.match(src,/function resetFetchCamera\(\)\{fetchCamera\?\.reset\(camera\);filmingFetch=false;/);
});

test('the fetch lens restores its original field of view on reset',()=>{
  const cam=createFetchCamera(),lens={fov:70,zoom:1,aspect:1,position:point(0,180,100),
    updates:0,updateProjectionMatrix(){this.updates++;}};
  cam.film(0,{dogs:[]},null,{},0,cx,cy,lens,point(0,100,0),point(0,0,0),point(0,0,0));
  lens.fov=77;cam.reset(lens);
  assert.equal(lens.fov,70);assert.equal(lens.updates,1);
});
