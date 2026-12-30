import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import * as glide from './camera_glide.js';
import {createSightline} from './camera_occlusion.js';
import {createOperator,createFamilySubjects} from './life_camera.js';

// The automatic camera in the small rooms (owner 12/30).
const three=process.env.HOME3D_THREE_MODULE;
const TAN=Math.tan(73*Math.PI/360);
const v=(x,y,z)=>({x,y,z});
// Height of `p` in the picture: 1 is the top edge.
function height(eye,aim,p){
  const x=aim.x-eye.x,y=aim.y-eye.y,z=aim.z-eye.z,flat=Math.hypot(x,z),pitch=Math.atan2(y,flat);
  const ahead=((p.x-eye.x)*x+(p.z-eye.z)*z)/flat;
  return Math.tan(Math.atan2(p.y-eye.y,ahead)-pitch)/TAN;
}

for(const fps of [30,60])test(`close to the lens, the picture tilts up to keep his head, slowly (${fps} fps)`,()=>{
  const keeper=glide.createHeadKeeper(), eye=v(0,150,0), crown=v(0,188,62);
  const aimed=()=>v(0,105,100);
  assert.ok(height(eye,aimed(),crown)>1,'as it was, the head is out');
  let pitch=Math.atan2(105-150,100), aim;
  for(let i=0;i<fps*2;i++){
    aim=aimed();
    keeper.keep(1/fps,eye,aim,crown,TAN,4/3);
    const now=Math.atan2(aim.y-eye.y,100);
    assert.ok((now-pitch)*fps<=.91,'no faster than a slow tilt');
    pitch=now;
  }
  assert.ok(height(eye,aim,crown)<.85,'the head is in');
  assert.deepEqual(eye,v(0,150,0),'the lens does not move');
  // He steps back: the tilt goes, and not at once.
  aim=aimed();keeper.keep(1/fps,eye,aim,v(0,188,400),TAN,4/3);
  assert.ok(aim.y>105&&aim.y-eye.y<0);
  for(let i=0;i<fps*4;i++){aim=aimed();keeper.keep(1/fps,eye,aim,v(0,188,400),TAN,4/3);}
  assert.ok(Math.abs(aim.y-105)<1e-6);
  keeper.reset();aim=aimed();keeper.keep(1/fps,eye,aim,v(0,150,-50),TAN,4/3);
  assert.deepEqual(aim,aimed(),'behind the lens there is nothing to tilt for');
});

test('a new spot he has not walked into yet is turned towards him, at once on the cut',()=>{
  const eye=v(0,150,0), crown=v(330,170,200);
  const aside=aim=>{
    const x=aim.x-eye.x,z=aim.z-eye.z;
    return Math.abs(Math.tan(Math.atan2(x*(crown.z-eye.z)-z*(crown.x-eye.x),x*crown.x+z*crown.z)))/(TAN*4/3);
  };
  const keeper=glide.createHeadKeeper();
  let aim=v(0,110,300);
  assert.ok(aside(aim)>1,'as it was, he is off the side');
  keeper.keep(1/30,eye,aim,crown,TAN,4/3,true);
  assert.ok(aside(aim)<.91);
  keeper.reset();aim=v(0,110,300);keeper.keep(1/30,eye,aim,crown,TAN,4/3);
  assert.ok(Math.atan2(Math.abs(aim.x),aim.z)*30<=1.41,'otherwise it turns at a set speed');
});

test('a pan held from before soon stops taking him out when the camera swings past',()=>{
  const keeper=glide.createHeadKeeper(), eye=v(0,150,0), crown=v(330,170,200);
  const to=heading=>v(Math.sin(heading)*300,110,Math.cos(heading)*300);
  const his=Math.atan2(crown.x,crown.z), heading=aim=>Math.atan2(aim.x,aim.z);
  let aim=to(0);keeper.keep(1/30,eye,aim,crown,TAN,4/3,true);
  assert.ok(heading(aim)>.2,'a pan is held');
  // The camera under it swings to the other side of him, fast.
  let last=null;
  for(let i=1;i<=10;i++){
    aim=to((his+.3)*i/10);keeper.keep(1/30,eye,aim,crown,TAN,4/3);
    if(last!==null)assert.ok(Math.abs(heading(aim)-last)*30<=(his+.3)/10*30+.01,'no faster than the swing itself');
    last=heading(aim);
  }
  assert.ok(Math.abs(Math.tan(heading(aim)-his))/(TAN*4/3)<.91,'he is in the picture');
});

test('a door edge beside the middle of him is looked through while he stands',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(), feet=new T.Vector3(0,0,-200);
  camera.position.set(0,150,200);
  const material=new T.MeshBasicMaterial();
  const post=new T.Mesh(new T.BoxGeometry(6,250,6),material);
  post.position.set(5,125,0);post.updateMatrixWorld();   // 10 cm beside him, from the lens
  const sight=createSightline(T,camera);
  sight.update([post],feet,{dt:.1});
  assert.ok(!sight.has(post),'the middle rays miss it');
  sight.restore();
  sight.update([post],feet,{dt:.1,body:true});
  assert.ok(sight.has(post));
});

test('three see-through walls over one another are all but taken away; two are left as they were',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera(), feet=new T.Vector3(0,0,-200);
  camera.position.set(0,150,200);
  const wall=z=>{const m=new T.Mesh(new T.BoxGeometry(200,260,8),new T.MeshBasicMaterial());
    m.position.set(0,130,z);m.userData.h=260;m.updateMatrixWorld();return m;};
  const walls=[wall(100),wall(0),wall(-100)];
  const sight=createSightline(T,camera);
  const settle=list=>{sight.restore();for(let i=0;i<60;i++)sight.update(list,feet,{dt:.05});return list.map(m=>m.material.opacity);};
  for(const o of settle(walls.slice(0,2)))assert.ok(o>.2,'two walls '+o);
  for(const o of settle(walls))assert.ok(o<.05,'three walls '+o);
});

// A mirror a hand from his face, between him and every lens in front of him: the basin's own, which
// nothing fades because he is using it.
test('at the basin the lens does not settle where the mirror hides him',()=>{
  const mirror={min:{x:-60,y:80,z:-22},max:{x:60,y:220,z:-18}};
  const operator=createOperator({boxes:()=>[mirror]});
  const at={dt:1/30,x:0,z:0,head:172,walking:false,key:'brush:0',yaw:0,others:[],
    compose:null,eye:{x:0,y:200,z:240},aim:{x:0,y:110,z:0},still:false,tan:.74,aspect:4/3};
  for(let i=0;i<30*4;i++)operator.tick(at);
  const e=operator.shot.eye;
  // Where the line to `y` on him passes the mirror's glass.
  const through=y=>{const t=(-20-e.z)/(0-e.z),x=e.x*(1-t),h=e.y+(y-e.y)*t;return t>0&&t<1&&Math.abs(x)<60&&h>80&&h<220;};
  assert.ok(!through(160)&&!through(112),'head and chest clear: '+JSON.stringify(e));
});

test('the head kept in the picture is only read: the family camera keeps its own',()=>{
  const e=[1,0,0,0, 0,1,0,0, 0,0,1,0, 30,170,40,1];
  const bone={isBone:true,name:'Head',matrixWorld:{elements:e},getWorldPosition:out=>Object.assign(out,{x:30,y:170,z:40})};
  const root={traverse:see=>see(bone)};bone.parent=root;
  const now={head:{x:1,y:2,z:3},fx:0,fz:1,dogs:[]};
  const subjects=createFamilySubjects({avatar:{root},now,marks:[],point:{},cx:0,cy:0,wall:()=>1,room:()=>0});
  const out={};
  assert.ok(subjects.crown(out));
  assert.deepEqual(out,{x:30,y:188,z:50});
  assert.deepEqual(now,{head:{x:1,y:2,z:3},fx:0,fz:1,dogs:[]});
});

for(const fps of [30,60])test(`the head tilt and the camera under it turn at 40 deg/s together (${fps} fps)`,()=>{
  const keeper=glide.createHeadKeeper(), eye=v(0,150,0), crown=v(0,182,100), under=.5;   // rad/s it swings by itself
  let was=null,fast=0;
  for(let i=0;i<fps;i++){
    const h=under*i/fps, aim=v(Math.sin(h)*100,120,Math.cos(h)*100);
    keeper.keep(1/fps,eye,aim,v(Math.sin(h)*100,crown.y,Math.cos(h)*100),TAN,4/3);
    const now=[Math.atan2(aim.x,aim.z),Math.atan2(aim.y-eye.y,Math.hypot(aim.x,aim.z))];
    if(was)fast=Math.max(fast,Math.hypot(now[0]-was[0],now[1]-was[1])*fps);
    was=now;
  }
  assert.ok(fast<=.71,String(fast*180/Math.PI));
});
