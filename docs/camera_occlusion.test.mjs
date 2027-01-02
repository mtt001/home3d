import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {windowShelf} from './living_finish.js';
import {followPose,wallFraction} from './fpv_orbit.js';
import {createFormView} from './fpv_workout.js';
import {createSightline,createAvoidance,createLensGuard,createPartitions} from './camera_occlusion.js';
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

test('only a piece the lens is in or nearly touching fades; a counter seen from above stays',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(45,4/3);
  const material=new T.MeshBasicMaterial();
  function piece(id,w,h,d,x,z) {
    const g=new T.Group(), m=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    m.position.y=h/2;g.add(m);g.position.set(x,0,z);g.userData.id=id;
    return g;
  }
  // The 12/22 rack the boom ended inside (lens just under its top), a counter and
  // tap below the lens, a tall back that only covers the picture, and a rug.
  const rack=piece('rack',70,222,40,0,300), counter=piece('counter',60,143,60,0,340),
    back=piece('back',90,240,20,-75,170), rug=piece('rug',400,3,400,0,150);
  // A desk under a tall screen: the lens is inside its box, but touches nothing.
  const desk=piece('desk',120,75,60,0,300), screen=new T.Mesh(new T.BoxGeometry(50,40,4),material);
  screen.position.set(40,115,-28);desk.add(screen);
  const roots=[rack,counter,back,rug,desk], meshes=roots.map(g=>g.children[0]);
  const lens=createLensGuard(T,camera,()=>roots), sight=createSightline(T,camera);
  const step=()=>sight.update([],null,{dt:.05,lens});
  camera.position.set(0,202,310);
  step();
  assert.ok(sight.has(meshes[0]));
  assert.ok(meshes[0].material.opacity>.3,'no pop');
  for(let i=0;i<20;i++)step();
  assert.ok(meshes[0].material.opacity<.1);
  for(const m of meshes.slice(1))assert.equal(m.material,material);
  rack.position.x=600;
  camera.position.set(0,151,300);
  for(let i=0;i<20;i++)step();
  assert.ok(meshes.every(m=>m.material===material),'counter below the lens stays solid');
  counter.position.x=-600;
  camera.position.set(-20,128,310);
  for(let i=0;i<20;i++)step();
  assert.ok(meshes.every(m=>m.material===material),'a box of mostly air does not count');
});

test('while he works, what hides only his legs stays solid; what hides his chest still fades',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(), sight=createSightline(T,camera), feet=new T.Vector3();
  camera.position.set(0,150,200);
  const material=new T.MeshBasicMaterial();
  const box=(h,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(60,h,10),material);m.position.set(0,y,z);m.updateMatrixWorld();return m;};
  const counter=box(70,35,60), post=box(20,125,40);
  sight.update([counter],feet,{working:true});
  assert.equal(counter.material,material);
  sight.update([counter,post],feet,{working:true});
  assert.ok(sight.has(post));
  sight.restore();sight.update([counter],feet);
  assert.ok(sight.has(counter),'walking, his feet still count');
});

test('a dog behind a chair shows: the whole chair fades; the counter he works at stays',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(), sight=createSightline(T,camera), feet=new T.Vector3(0,0,-200);
  camera.position.set(0,150,200);
  const material=new T.MeshBasicMaterial();
  const box=(w,h,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,6),material);m.position.set(0,y,z);m.updateMatrixWorld();return m;};
  const slat=box(60,30,55,60), seat=box(8,4,4,70), chair=[slat,seat];
  const dogs=[{x:0,y:0,z:0,heading:0}], whole=o=>chair.includes(o)?chair:null;
  sight.update(chair,feet,{dogs,whole,working:true});
  assert.ok(chair.every(m=>sight.has(m)),'the part no ray touched goes too');
  sight.restore();
  sight.update(chair,feet,{dogs:[{x:0,y:0,z:-150,heading:0}],whole});
  sight.restore();
  const counter=box(80,90,45,-160);
  sight.update([counter],feet,{dogs:[{x:0,y:0,z:-170,heading:0}],working:true});
  assert.equal(counter.material,material);
});

test('a standing shot comes closer past a chair in front of a dog, eases, and never moves while steered',()=>{
  const clear={containsPoint:()=>false,distanceToPoint:()=>999,max:{y:80}};
  class V{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
    copy(v){return this.set(v.x,v.y,v.z);}subVectors(a,b){return this.set(a.x-b.x,a.y-b.y,a.z-b.z);}
    normalize(){const n=Math.hypot(this.x,this.y,this.z)||1;return this.set(this.x/n,this.y/n,this.z/n);}
    distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}}
  // Stand-in ray: anything further back than z=230 looks through the chair.
  const T={Vector3:V,Ray:class{constructor(){this.origin=new V();this.direction=new V();}
    intersectBox(box,out){if(this.origin.z<230)return null;return out.copy(this.origin);}}};
  const pose=yaw=>({dx:300*Math.sin(yaw),dz:300*Math.cos(yaw),y:200,targetX:0,targetY:90,targetZ:0});
  const feet=new V(), extra={boxes:[clear],dogs:[{x:0,y:0,z:100}]};
  const steer=createAvoidance(T,{});
  const held=steer.choose(.1,pose,feet,[],{...extra,hold:true});
  assert.deepEqual([held.dx,held.dz],[0,300]);
  let last=300,v;
  for(let i=0;i<150;i++){
    v=steer.choose(.033,pose,feet,[],extra);
    const r=Math.hypot(v.dx,v.dz);assert.ok(Math.abs(r-last)<20,'no jump');last=r;
  }
  assert.ok(v.dz<230,'clear of the chair');
});

test('the workout view starts on the side that does not have the screens on the left',()=>{
  const state={active:true,move:'march',pose:{pf:0,hands:[{floor:0},{floor:0}]}};
  const normal={dx:0,dz:260,y:160,targetX:0,targetY:90,targetZ:0};
  const at=dislike=>createFormView().frame(normal,{state,dt:.1,point:{x:0,y:0},yaw:0,orbit:{yaw:0,pitch:0,scale:1},clip:()=>1,dislike,still:true}).dx;
  assert.ok(at(side=>side>0?3:0)*at(side=>side<0?3:0)<0);
});
test('a tall cabinet just under the lens fades; a counter it looks down on stays',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(45,4/3),material=new T.MeshBasicMaterial();
  const piece=(id,h,x)=>{const g=new T.Group(),m=new T.Mesh(new T.BoxGeometry(50,h,84),material);
    m.position.y=h/2;g.add(m);g.position.set(x,0,0);g.userData.id=id;return g;};
  // 廚房-13 is 157 cm with its shelves; the fridge shot puts the lens about 20 cm over it.
  const cabinet=piece('廚房-13',157,0),counter=piece('counter',92,200);
  const lens=createLensGuard(T,camera,()=>[cabinet,counter]);
  camera.position.set(0,182,0);assert.deepEqual(lens(),[cabinet.children[0]]);
  camera.position.set(200,125,0);assert.deepEqual(lens(),[],'the counter stays');
  camera.position.set(0,230,0);assert.deepEqual(lens(),[],'far above, it is only furniture seen from above');
});

// He stands by the dog gate after changing the water, a dog walking round him: the lens went to and fro
// through the 和室 sliding door every second or two.
test('standing by the dog gate, dogs walking round him, the view keeps one side of the sliding door',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href),between=createPartitions(model);
  const box=(x,y,w,h,d)=>new T.Box3(new T.Vector3(x-w/2,0,y-d/2),new T.Vector3(x+w/2,h,y+d/2));
  const boxes=[box(510,470,92,80,52),box(700,648,120,76,66)];
  for(const [x,y] of [[520,480],[560,500]]){
    const avoidance=createAvoidance(T,{}),feet=new T.Vector3(x,0,y),point={x,y},eye=new T.Vector3();
    const pose=o=>followPose({point,yaw:Math.PI,seated:false,smartCamera:true,orbit:{yaw:o,pitch:0,scale:1},walls});
    let anchor,moves=0,behind=0;
    for(let i=0;i<60*30;i++){
      const dogs=[0,1].map(k=>{const a=i/60+k*2.5;return {x:x+70*Math.cos(a),y:0,z:y+70*Math.sin(a)};});
      const v=avoidance.choose(1/30,pose,feet,[],{boxes,between,dogs,still:true});
      eye.set(x+v.dx,v.y,y+v.dz);
      if(i<2*30)continue;
      if(between(eye.x,eye.y,eye.z,x,y))behind++;
      anchor??=eye.clone();if(eye.distanceTo(anchor)>60){moves++;anchor.copy(eye);}
    }
    assert.ok(moves<=8,`${moves} changes of place in a minute at ${x},${y}`);
    assert.equal(behind,0,'nothing between him and the lens');
  }
});
