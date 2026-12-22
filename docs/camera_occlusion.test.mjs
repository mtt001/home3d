import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {windowShelf} from './living_finish.js';
import {followPose,wallFraction} from './fpv_orbit.js';
import {createSightline,createAvoidance,createLensGuard} from './camera_occlusion.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const walls=model.walls.concat(model.openings.filter(o=>['pier','window','tvwall'].includes(o.type)));
const three=process.env.HOME3D_THREE_MODULE;
test('4C restored armchair, rack, return shelf and dog ray fade locally and recover',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(), sight=createSightline(T,camera);
  const shared=new T.MeshToonMaterial(), feet=new T.Vector3(809.2,0,24.7);
  const boxes=['客廳-1','客廳掃描-10','客廳-4'].map(id=>{
    const f=model.furniture.find(o=>o.id===id);
    const m=new T.Mesh(new T.BoxGeometry(f.w,f.h,f.d),shared);
    m.position.set(f.x,f.h/2,f.y);m.rotation.y=-f.angle;m.updateMatrixWorld();
    return m;
  });
  const shelf=windowShelf(T);
  shelf.position.set(659.2,0,28);shelf.updateMatrixWorld();
  const meshes=boxes.concat(shelf.children);
  const step=(targets=[])=>sight.update(meshes,feet,{dt:.05,targets});
  camera.position.set(700,315,419);
  step(); const [chair,rack,table]=boxes;
  assert.ok(sight.has(chair)); assert.ok(chair.material.opacity>.25&&chair.material.opacity<1);
  assert.equal(table.material,shared);
  for(let i=0;i<15;i++)step();
  assert.ok(Math.abs(chair.material.opacity-.25)<.001);
  camera.position.set(933,142,34);
  for(let i=0;i<12;i++)step();
  assert.equal(chair.material,shared);assert.ok(sight.has(rack));
  camera.position.set(670,175,120);
  for(let i=0;i<12;i++)step([new T.Vector3(670,72,0)]);
  assert.ok(shelf.children.some(sight.has));
  sight.restore();
  assert.ok(boxes.every(m=>m.material===shared));assert.equal(shared.opacity,1);
});

test('bounded steering clears tall furniture without crossing a 4C wall',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const feet=new T.Vector3(780,0,65),point={x:feet.x,y:feet.z};
  const shelf=new T.Mesh(new T.BoxGeometry(46,220,26),new T.MeshBasicMaterial());
  shelf.position.set(780,110,196);shelf.updateMatrixWorld();
  const sight=createSightline(T,new T.PerspectiveCamera()), steer=createAvoidance(T,sight);
  const pose=yaw=>followPose({point,yaw:0,orbit:{yaw,pitch:0,scale:1},walls});
  let v;
  for(let i=0;i<60;i++){
    v=steer.choose(.033,pose,feet,[shelf]);
    assert.ok(Math.abs(Math.atan2(v.dx,v.dz))<=40*Math.PI/180);
    assert.ok(wallFraction(walls,point,v.dx,v.dz)>.999);
  }
  assert.ok(Math.abs(v.dx)>45);
  assert.ok(!sight.obstructed([shelf],new T.Vector3(point.x+v.dx,v.y,point.y+v.dz),feet));
});

test('a piece on the lens or across the picture fades; his own seat and pieces out of view stay',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(45,4/3), feet=new T.Vector3(0,0,0);
  camera.position.set(0,200,300);camera.lookAt(0,100,0);
  const material=new T.MeshBasicMaterial();
  function piece(id,w,h,d,x,z) {
    const g=new T.Group(), m=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    m.position.y=h/2;g.add(m);g.position.set(x,0,z);g.userData.id=id;
    return g;
  }
  // A rack the boom ended inside, a tall back beside the line to him, his seat,
  // a cabinet behind the lens, one far behind him and a rug.
  const rack=piece('rack',70,210,40,0,300), back=piece('back',90,150,20,-75,170),
    seat=piece('seat',60,90,60,0,0), behind=piece('behind',200,240,40,0,460),
    far=piece('far',300,240,40,0,-250), rug=piece('rug',400,3,400,0,150);
  const roots=[rack,back,seat,behind,far,rug];
  const lens=createLensGuard(T,camera,()=>roots), sight=createSightline(T,camera);
  const meshes=roots.map(g=>g.children[0]);
  const step=()=>sight.update(meshes.slice(3),feet,{dt:.05,lens,seatId:'seat'});
  step();
  assert.ok(sight.has(meshes[0]) && sight.has(meshes[1]));
  assert.ok(meshes[0].material.opacity>.3,'no pop');
  for(let i=0;i<20;i++)step();
  assert.ok(meshes[0].material.opacity<.1 && meshes[1].material.opacity<.1);
  for(const m of meshes.slice(2))assert.equal(m.material,material);
  rack.position.x=600;back.position.x=-600;
  for(let i=0;i<20;i++)step();
  assert.ok(meshes.every(m=>m.material===material));
});
