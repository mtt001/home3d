import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,fadeOut} from './owner_life.js';
import {BREW_STOW as STOW} from './life_brew_schedule.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
import {finishCoffee} from './life_saucer.js';

// The shirt is rigid on Torso. Build its actual triangle shell once, in cm
// relative to that bone. Cast to +X for parity, then use nearest surface
// distance so a grazing contact on the sloping waist is not overestimated.
function shell(T,m,frame){
 const p=m.userData.parts.find(x=>x.name==='outfit-smooth-shirt-torso');
 const vertices=Array.from({length:p.vertexCount},(_,i)=>
  m.getVertexPosition(p.vertexStart+i,new T.Vector3()).applyMatrix4(m.matrixWorld).applyMatrix4(frame));
 const box=new T.Box3().setFromPoints(vertices),faces=[];
 const point=i=>vertices[m.geometry.index.getX(i)-p.vertexStart];
 for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
  const tri=new T.Triangle(point(i),point(i+1),point(i+2));
  if(tri.getArea()<1e-8)continue;
  faces.push({tri,b:new T.Box3().setFromPoints([tri.a,tri.b,tri.c])});
 }
 const ray=new T.Ray(new T.Vector3(),new T.Vector3(1,0,0)),hit=new T.Vector3();
 return {back:box.min.z,depth(v){
  if(!box.containsPoint(v))return 0;
  ray.origin.copy(v);
  let count=0;
  for(const {tri,b} of faces)if(v.y>=b.min.y&&v.y<=b.max.y&&v.z>=b.min.z&&v.z<=b.max.z&&
    ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))count++;
  if(count%2===0)return 0;
  let d=Infinity;
  for(const {tri,b} of faces){
   if(b.distanceToPoint(v)>=d)continue;
   const dist=tri.closestPointToPoint(v,hit).distanceTo(v);if(Number.isFinite(dist))d=Math.min(d,dist);
  }
  return d;
 }};
}
test('brew and served coffee: arm clearance, back plane and resting elbow at 30 fps',{skip:!three},async t=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const {sculptedHands}=await import('../tools/hands_fixture.mjs');
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 assert.ok(spot);
 const {avatar,THREE:T,bone}=await load(),root=avatar.root;
 const hands=await sculptedHands(T,root);
 assert.ok(hands?.mesh,'sculpted hands loaded');
 const fps=30,opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/fps};
 const v=new T.Vector3(),q=new T.Vector3();
 const meshes=[];
 root.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight,idx=[];
  for(let i=0;i<si.count;i++){
   let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
   const name=m.skeleton.bones[si.getComponent(i,b)].name;
   const part=/thumb|index|middle|ring|pinky|finger|fseg/i.test(name)?'finger':/palm|wrist|hand/i.test(name)?'hand':
    /sleeve-elbow/i.test(name)?'elbow':/forearm-twist|lowerarm|forearm/i.test(name)?'forearm':
    /shirt-swing|shirt-lift/i.test(name)?'sleeve':/upperarm|clav|shoulder/i.test(name)?'upper':null;
   const side=/(?:l$|-l(?:-|$))/i.test(name)?'L':/(?:r$|-r(?:-|$))/i.test(name)?'R':'?';
   if(part)idx.push([i,side+':'+part]);
  }
  if(idx.length)meshes.push({m,idx});
 });
 assert.ok(meshes.length>=2,'arm and sculpted hand geometry present');
 const torso=bone('torso'),frame=new T.Matrix4(),inv=new T.Matrix4(),peak={};
 const coffee=station('coffee',model.furniture,nav,spot.end,{fromBrew:true});
 let shirt;
 function check(life,phase){
  avatar.update({...opts,x:life.end.x,z:life.end.y,yaw:life.yaw,life});
  hands.update(life,1/fps,life.t===0);root.updateMatrixWorld(true);
  torso.getWorldScale(q);
  frame.makeScale(q.x,q.y,q.z).multiply(inv.copy(torso.matrixWorld).invert());
  shirt??=shell(T,root.getObjectByName('outfit-baked'),frame);
  const note=(key,d)=>{
   if(!Number.isFinite(d))throw Error(key);
   if(d>0&&(!peak[key]||peak[key].d<d))peak[key]={d,t:life.t,phase};
  };
  for(const side of ['l','r']){
   const shoulder=bone('upperarm'+side).getWorldPosition(v).y;
   const elbow=bone('lowerarm'+side).getWorldPosition(v).y;
   const wrist=bone('palm'+side).getWorldPosition(v).y;
   if(wrist<=torso.getWorldPosition(v).y)note(side+' high elbow',elbow-shoulder+12);
  }
  for(const {m,idx} of meshes){
   for(const [i,part] of idx){
    m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).applyMatrix4(frame);
    if(/:upper|:sleeve/.test(part))note(part+' behind',shirt.back-v.z);
    else note(part+' penetration excess',shirt.depth(v)-1);
   }
  }
 }
 for(const [id,stops] of [['brew',[44,2.9,7.3,13.2,18.2,24,30.1,36.7,41.5]],['coffee',[40,1.6,3.5,6.2]]]){
  for(const stop of stops){
   const life={...(id==='brew'?spot:coffee),id,fromBrew:id==='coffee',choreography:true};
   for(let f=0;f<20;f++)avatar.update({...opts,life:null});
   for(let f=0;f<=Math.round(stop*fps);f++){
    life.t=f/fps;life.weight=ease(1.6*life.t);
    if(stop===stops[0])check(life,id);
    else {avatar.update({...opts,life});hands.update(life,1/fps,f===0);}
   }
   const phase=id+' exit '+stop;
   if(id==='coffee'){
    const x=life.coffeeExit=finishCoffee(life);
    while(x.remaining>0){
     x.remaining=Math.max(0,x.remaining-1/fps);
     life.t=x.end-x.direction*x.remaining;check(life,phase);
    }
   }
   if(id==='brew'&&stop<44)for(life.stow=0;life.stow<STOW;){life.stow=Math.min(STOW,life.stow+1/fps);check(life,phase);}
   const rate=fadeOut(life);
   for(let f=1;f<=Math.ceil(fps/rate);f++){
    life.weight=ease(1-rate*f/fps);check(life,phase);
   }
  }
  t.diagnostic(id+' '+JSON.stringify(peak));
 }
 // An early stop may brush the shirt for a moment, under 1 cm more than while he brews.
 assert.deepEqual(Object.fromEntries(Object.entries(peak).filter(([,p])=>!(/exit/.test(p.phase)&&p.d<1))),{});
});
