import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {clearFollowEye,followPose,wallFraction,LEVEL} from './fpv_orbit.js';
import {createGlide} from './camera_glide.js';
import {createAvoidance,createLensGuard} from './camera_occlusion.js';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {withTree,setFestive} from './christmas_tree.js';
import {withRoomPieces} from './rooms_floor.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {placeDining} from './dining_placement.js';

// The walks the owner saw from straight above his head, on the floor plan as the page furnishes it.
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
setFestive(()=>true);
const fan={id:'客廳-7',category:'fan',name:'窗邊立扇',x:683,y:70,w:40,d:38,h:101,angle:.52};
const items=[...M.furniture,fan].map(f=>({...f,visible:true}));
placeDining(items);applyKitchenPhoto(items);
const furnished=withTree(withRoomPieces(items));
const nav=createNav(M,()=>furnished);
const cameraWalls=[...M.walls,...M.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
const inRoom=(x,y,{points})=>{let v=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [a,b]=points[i],[c,d]=points[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)v=!v;}return v;};
const beside=(w,side)=>{const dx=w.x1-w.x0,dy=w.y1-w.y0,len=Math.hypot(dx,dy)||1,off=(w.t||12)/2+14;let n=0;
  for(let i=0;i<9;i++){const a=(i+.5)/9,x=w.x0+dx*a-dy/len*off*side,y=w.y0+dy*a+dx/len*off*side;if(M.rooms.some(r=>inRoom(x,y,r)))n++;}return n;};
const outerWalls=cameraWalls.filter(w=>w.type==='window'||beside(w,1)<7||beside(w,-1)<7);

const rug={x:860,y:330};
export function walks(){
  const out={};
  const go=(name,id,from)=>{const s=station(id,items,nav,from);assert.ok(s?.path?.length,'no way: '+name);out[name]=[from,...s.path];return s.path.at(-1);};
  const desk=go('rug → desk','desk',rug),kitchen=go('rug → kitchen','cook',rug);
  go('kitchen → bedroom','sleep',kitchen);go('desk → balcony','balcony',desk);
  const sink=go('rug → sink','wash',rug);go('sink → bed','sleep',sink);go('overview → sink','wash',{x:905,y:560});
  return out;
}

// The page's own frame for a walk, 30 a second: boom, the furniture's say, glide, wall guard.
export function film(T,route,{width=1376,height=1032,orbit={yaw:0,pitch:0,scale:1},fps=30}={}){
  const frames=[];
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*fps/93)),yaw=Math.atan2(b.x-a.x,-(b.y-a.y));
    if(Math.hypot(b.x-a.x,b.y-a.y)>1)for(let k=0;k<n;k++)frames.push({x:a.x+(b.x-a.x)*k/n,y:a.y+(b.y-a.y)*k/n,yaw});
  }
  const roots=furnished.filter(f=>f.w&&f.d&&f.h).map(f=>{
    const m=new T.Mesh(new T.BoxGeometry(f.w,f.h,f.d),new T.MeshBasicMaterial());
    m.position.set(f.x,(f.z||0)+f.h/2,f.y);m.rotation.y=-(f.angle||0);const g=new T.Group();g.userData.id=f.id||f.name;g.add(m);g.updateMatrixWorld(true);return g;});
  // The page's walls are bare meshes among the furniture: the boom may pass an inner one, but it counts against a view.
  for(const w of cameraWalls){
    const dx=w.x1-w.x0,dz=w.y1-w.y0,h=w.h||250,m=new T.Mesh(new T.BoxGeometry(Math.hypot(dx,dz),h,w.t||12),new T.MeshBasicMaterial());
    m.position.set((w.x0+w.x1)/2,h/2,(w.y0+w.y1)/2);m.rotation.y=-Math.atan2(dz,dx);m.updateMatrixWorld(true);roots.push(m);
  }
  const camera=new T.PerspectiveCamera(73,width/height,2,5000),glide=createGlide(),avoidance=createAvoidance(T),guard=createLensGuard(T,camera,()=>roots);
  const feet=new T.Vector3(),dt=1/fps,out=[],prev=new T.Vector3(),look=new T.Vector3(),p=new T.Vector3();
  let yaw=frames[0].yaw;
  for(const [i,f] of frames.entries()){
    yaw+=Math.atan2(Math.sin(f.yaw-yaw),Math.cos(f.yaw-yaw))*Math.min(1,dt*8);
    feet.set(f.x,0,f.y);
    const pose=offset=>followPose({point:f,yaw,seated:false,orbit:{...orbit,yaw:orbit.yaw+offset},walls:outerWalls,smartCamera:true});
    const view=avoidance.choose(dt,pose,feet,[],{boxes:guard.boxes(),hold:!!(orbit.yaw||orbit.pitch)||orbit.scale!==1});
    const eye=new T.Vector3(f.x+view.dx,view.y,f.y+view.dz),aim=new T.Vector3(f.x+view.targetX,view.targetY,f.y+view.targetZ);
    glide.tick(dt,eye,aim,{level:view.level?LEVEL:0,clip:(t,dx,dz)=>wallFraction(outerWalls,{x:t.x,y:t.z},dx,dz)});
    if(i)clearFollowEye(eye,aim,prev,look,outerWalls,0,0,dt);
    const jump=i?eye.distanceTo(prev):0,turn=i?look.clone().sub(prev).angleTo(aim.clone().sub(eye)):0;
    prev.copy(eye);look.copy(aim);
    camera.position.copy(eye);camera.lookAt(aim);camera.updateMatrixWorld(true);
    const ndc=h=>p.set(f.x,h,f.y).project(camera);
    const head=ndc(174).clone(),waist=ndc(95).clone(),foot=ndc(0).clone();
    const framed=v=>Math.abs(v.x)<1&&Math.abs(v.y)<1&&v.z<1;
    const d=aim.clone().sub(eye);
    out.push({pitch:Math.atan2(-d.y,Math.hypot(d.x,d.z))*180/Math.PI,far:Math.hypot(eye.x-f.x,eye.z-f.y),
      share:(head.y-foot.y)/2,waistUp:framed(head)&&framed(waist),jump,turn:turn*180/Math.PI});
  }
  return out;
}
export const summary=frames=>{
  const max=k=>Math.max(...frames.map(f=>f[k])),min=k=>Math.min(...frames.map(f=>f[k])),part=test=>frames.filter(test).length/frames.length;
  return {frames:frames.length,pitchMax:Math.round(max('pitch')),steep:+(part(f=>f.pitch>40)*100).toFixed(0),
    nearest:Math.round(min('far')),shareMax:Math.round(max('share')*100),big:Math.round(part(f=>f.share>.62)*100),
    waistUp:Math.round(part(f=>f.waistUp)*100),jump:Math.round(max('jump')),turn:+max('turn').toFixed(1)};
};

test('walking indoors he is seen from the side of the room, never from on top of his head',{skip:!threePath},async()=>{
  const T=await import(pathToFileURL(threePath));
  for(const [name,route] of Object.entries(walks())){
    const s=summary(film(T,route)),say=name+' '+JSON.stringify(s);
    assert.ok(s.pitchMax<=40,say);
    assert.ok(s.shareMax<=62,say);
    assert.ok(s.waistUp>=95,say);
    assert.ok(s.jump<=30&&s.turn<=12,say);
  }
});
test('a view the viewer has steered is left as they set it',{skip:!threePath},async()=>{
  const T=await import(pathToFileURL(threePath)),route=walks()['rug → desk'];
  const high=summary(film(T,route,{orbit:{yaw:0,pitch:.6,scale:1}}));
  assert.ok(high.pitchMax>summary(film(T,route)).pitchMax+10,'the tilt the viewer chose stays '+JSON.stringify(high));
});
test('drawn in with + he stays that near: the camera does not go hunting for more room',{skip:!threePath},async()=>{
  const T=await import(pathToFileURL(threePath)),route=walks()['rug → desk'];
  const near=summary(film(T,route,{orbit:{yaw:0,pitch:0,scale:2}}));
  assert.ok(near.nearest<180&&near.pitchMax<=40,JSON.stringify(near));
});
