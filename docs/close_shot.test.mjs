import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {CLOSE,FOLLOW_AFTER,OPEN_QUIET,createCloseShots,closeAllowed,createReturn,createQuiet,dogFace} from './idle_camera.js';
import {createChoiceView,createLeapGuard} from './camera_choice.js';
import {createLensGuard} from './camera_occlusion.js';
import {wallFraction} from './fpv_orbit.js';
import {makeDogBrain} from './dog_brain.js';
import {withTree,setFestive} from './christmas_tree.js';
import {withRoomPieces} from './rooms_floor.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {placeDining} from './dining_placement.js';

// Ten minutes of a quiet afternoon at home, the dogs doing what they do (seeded by the brain itself).
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
setFestive(()=>true);
const items=M.furniture.map(f=>({...f,visible:true}));placeDining(items);applyKitchenPhoto(items);
const furnished=withTree(withRoomPieces(items));
const inRoom=(x,y,{points})=>{let v=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [a,b]=points[i],[c,d]=points[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)v=!v;}return v;};
const inside=(x,y)=>M.rooms.some(r=>inRoom(x,y,r));
const walls=[...M.walls,...M.openings.filter(o=>['window','pier','tvwall','slide','cabinet'].includes(o.type))];
const clear=(x,y,dx,dy)=>wallFraction(walls,{x,y},dx,dy);
// Left to himself he is as likely as not in front of the television, the dogs about him.
const owner={x:860,y:330,yaw:0};

async function home(){
  const T=await import(pathToFileURL(threePath));
  const roots=furnished.filter(f=>f.category!=='dog'&&f.w&&f.d&&f.h).map(f=>{
    const m=new T.Mesh(new T.BoxGeometry(f.w,f.h,f.d),new T.MeshBasicMaterial());
    m.position.set(f.x,(f.z||0)+f.h/2,f.y);m.rotation.y=-(f.angle||0);const g=new T.Group();g.userData.id=f.id||f.name;g.add(m);g.updateMatrixWorld(true);return g;});
  const guard=createLensGuard(T,new T.PerspectiveCamera(),()=>roots),solids=guard.solids();
  const slabs=walls.map(w=>{const dx=w.x1-w.x0,dz=w.y1-w.y0,h=w.h||w.top||M.wallHeight,m=new T.Mesh(new T.BoxGeometry(Math.hypot(dx,dz),h,w.t||12),new T.MeshBasicMaterial());
    m.position.set((w.x0+w.x1)/2,h/2,(w.y0+w.y1)/2);m.rotation.y=-Math.atan2(dz,dx);m.updateMatrixWorld(true);return m;});
  const solidMeshes=roots.map(g=>g.children[0]);
  return {T,solids,slabs,meshes:[...slabs,...solidMeshes]};
}

test('ten quiet minutes, eight days: a few short shots, her face in sight, no lens inside anything',{skip:!threePath},async()=>{
  const {T,solids,meshes}=await home();let total=0;
  for(const seed of ['',1,2,3,4,5,6,7]){
  const dogs=items.filter(f=>f.category==='dog').map(f=>({...f}));
  const brain=makeDogBrain(M,items.filter(f=>f.category!=='dog').concat(dogs),{seed});
  brain.setLivingRoom({life:true,dogLife:true,dogPair:true,hour:14,owner,needs:false,ownerActivity:{id:'tv',x:owner.x,y:owner.y}});
  const close=createCloseShots({clear,inside,solids:()=>solids});
  // What the page shows: the shot eased into from where it follows him, high behind him.
  const view=createChoiceView({clear,inside:()=>true,boxes:()=>[],cx:0,cy:0,storage:null}),leaps=createLeapGuard();
  const follow=()=>({eye:{x:owner.x,y:200,z:owner.y+90},aim:{x:owner.x,y:100,z:owner.y-60}});
  const last=follow(),ray=new T.Raycaster(),from=new T.Vector3(),to=new T.Vector3(),face={},dt=1/30,shots=[];
  let now=null;
  for(let i=0;i<600*30;i++){
    brain.update(dt);
    const shot=close.tick(dt,brain.poses,{allowed:true,owner,lens:{x:last.eye.x,y:last.eye.z,z:last.eye.y}});
    const want=shot?{eye:{x:shot.eye.x,y:shot.eye.z,z:shot.eye.y},aim:{x:shot.aim.x,y:shot.aim.z,z:shot.aim.y}}:follow();
    view.glide(dt,leaps.key(shot?'close':'auto',want.eye,want.aim,dt),want.eye,want.aim,last.eye,last.aim);
    Object.assign(last.eye,want.eye);Object.assign(last.aim,want.aim);
    if(!shot){now=null;continue;}
    if(!now)shots.push(now={at:i*dt,dog:shot.dog.id,doing:shot.dog.consider?'tilt':shot.dog.activity,frames:0,seen:0,buried:0,
      far:Math.hypot(shot.eye.x-dogFace(shot.dog,face).x,shot.eye.y-face.y),high:shot.eye.z});
    dogFace(shot.dog,face);from.copy(want.eye);to.set(face.x,face.z,face.y);
    ray.far=from.distanceTo(to)-4;ray.set(from,to.sub(from).normalize());
    now.frames++;if(!ray.intersectObjects(meshes,false).length)now.seen++;
    if(solids.some(box=>box.containsPoint(from)))now.buried++;
  }
  const table=shots.map(s=>({at:Math.round(s.at),dog:s.dog,doing:s.doing,s:+(s.frames*dt).toFixed(1),face:Math.round(s.seen/s.frames*100),cm:Math.round(s.far),high:Math.round(s.high),buried:s.buried}));
  if(process.env.CLOSE_TABLE)console.log(JSON.stringify(table));
  // One day may have only two; over eight days there are at least three a day.
  assert.ok(shots.length>=2&&shots.length<=10,JSON.stringify(table));total+=shots.length;
  for(const [i,s] of table.entries()){
    // In a shot of a second or two (she walked off) the glide into it is a large part: 0.3 s at most.
    assert.ok(s.face>=90||s.s*(100-s.face)/100<=.3,'face '+JSON.stringify(s));
    assert.equal(s.buried,0,'inside furniture '+JSON.stringify(s));
    assert.ok(s.s<=CLOSE.max+.1&&s.cm>=CLOSE.near&&s.cm<=CLOSE.far&&s.high>=CLOSE.low&&s.high<=CLOSE.high,JSON.stringify(s));
    if(i)assert.ok(s.at-table[i-1].at>=CLOSE.rest,'too often '+JSON.stringify(table));
  }
  }
  assert.ok(total>=24,total+' shots in eight days');
});

test('any input hands the camera back at once, and his own moments are never cut away from',()=>{
  const on={},quiet=createQuiet({addEventListener(name,f){on[name]=f;}});
  const s={auto:true,quiet:0,scene:'tv'};
  quiet.tick(FOLLOW_AFTER);
  const allowed=()=>closeAllowed({...s,quiet:quiet.seconds});
  const close=createCloseShots({clear:()=>1,inside:()=>true,solids:()=>[]});
  const dogs=[{id:'a',x:800,y:400,heading:0,activity:'yawn'}];
  assert.ok(close.tick(1/30,dogs,{allowed:allowed(),owner}));
  for(let i=0;i<30;i++)close.tick(1/30,dogs,{allowed:allowed(),owner});
  on.pointerdown({type:'pointerdown'});
  assert.equal(close.tick(1/30,dogs,{allowed:allowed(),owner}),null);
  assert.equal(close.active,false);
  for(const key of ['steered','walking','busyHands','exercising','guiding','outing','stillOpening','night'])
    assert.equal(closeAllowed({auto:true,quiet:999,[key]:true}),false,key);
  for(const scene of ['eat','feed','cook','wash','brew','laundry'])assert.equal(closeAllowed({auto:true,quiet:999,scene}),false,scene);
  assert.equal(closeAllowed({auto:false,quiet:999}),false,'a chosen view wins');
  assert.equal(closeAllowed({auto:true,quiet:OPEN_QUIET,opening:true}),true);
  assert.equal(closeAllowed({auto:true,quiet:OPEN_QUIET}),false);
});

test('the opening has one shot of the dog that brought the ball, and only one',()=>{
  const close=createCloseShots({clear:()=>1,inside:()=>true,solids:()=>[]});
  const dog={id:'a',x:860,y:400,heading:1,activity:undefined};
  let shots=0,was=false;
  for(let i=0;i<300*10;i++){const s=close.tick(.1,[dog],{allowed:true,owner,give:dog});if(s&&!was)shots++;was=!!s;}
  assert.equal(shots,1);
});

test('a dog alone rolling on her back is worth a look only after a long while without a shot',()=>{
  const close=createCloseShots({clear:()=>1,inside:()=>true,solids:()=>[]});
  const dog={id:'a',x:800,y:400,heading:0,activity:''};
  const roll=()=>{dog.activity='belly';const s=close.tick(.1,[dog],{allowed:true,owner});dog.activity='';return s;};
  close.tick(.1,[dog],{allowed:true,owner});
  assert.equal(roll(),null,'not yet');
  for(let i=0;i<CLOSE.rest*11;i++)close.tick(.1,[dog],{allowed:true,owner});
  assert.ok(roll());
});

test('the ball has come back when a dog that went off is at his feet again',()=>{
  const back=createReturn(),dogs=[{id:'a',x:860,y:380},{id:'b',x:900,y:390}];
  assert.equal(back(dogs,owner),null,'neither has been anywhere');
  dogs[0].x=1100;assert.equal(back(dogs,owner),null);
  dogs[0].x=880;assert.equal(back(dogs,owner),dogs[0]);
  assert.equal(back(dogs,owner),null,'once per trip');
});

test('a shot never flies through him, nor across the flat, nor after a dog that ran off',()=>{
  const open={clear:()=>1,inside:()=>true,solids:()=>[]};
  const dog=(o={})=>({id:'a',x:500,y:300,heading:0,elevation:0,activity:'',actionTime:0,...o});
  const way=(a,b,p)=>{let m=9e9;for(let k=0;k<=1;k+=.01)m=Math.min(m,Math.hypot(a.x+(b.x-a.x)*k-p.x,a.y+(b.y-a.y)*k-p.y));return m;};
  let shots=0;
  for(let turn=0;turn<6.28;turn+=.2){
    const him={x:560,y:300},lens={x:him.x+Math.cos(turn)*200,y:him.y+Math.sin(turn)*200,z:160};
    const shot=createCloseShots(open).tick(.1,[dog()],{allowed:true,owner:him,lens,give:dog()});
    if(shot){shots++;assert.ok(way(lens,shot.eye,him)>=44,'turn '+turn.toFixed(1));}
  }
  assert.ok(shots>8,shots+' shots');
  assert.equal(createCloseShots(open).tick(.1,[dog()],{allowed:true,owner:{x:560,y:300},lens:{x:1300,y:300,z:160},give:dog()}),null);
  const gone=dog({x:900});
  assert.equal(createCloseShots(open).tick(.1,[gone],{allowed:true,owner:{x:560,y:300},lens:{x:800,y:500,z:160},give:gone}),null);
});
