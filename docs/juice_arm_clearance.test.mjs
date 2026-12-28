import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,fadeOut} from './owner_life.js';
import {STOW} from './life_brew_schedule.js';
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

test('juice upper arms and sleeves clear the fitted shirt and apron',{skip:!three},async t=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 const {prepareJuice}=await import('./life_kitchen.js');await prepareJuice();
 const {sculptedHands}=await import('../tools/hands_fixture.mjs');
 const {avatar,THREE:T,bone}=await load(),root=avatar.root,torso=bone('torso');
 const hands=await sculptedHands(T,root);
 const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60};
 const v=new T.Vector3(),scale=new T.Vector3(),frame=new T.Matrix4(),inv=new T.Matrix4(),peak={};
 const meshes=[];
 root.traverse(m=>{
  if(!m.isSkinnedMesh||m.name==='outfit-apron')return;
  const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;if(!si||!sw)return;
  const idx=[];
  for(let i=0;i<si.count;i++){
   let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
   const name=m.skeleton.bones[si.getComponent(i,b)].name;
   if(/upperarm|shirt-swing|shirt-lift|sleeve/i.test(name))idx.push([i,name]);
  }
  if(idx.length)meshes.push({m,idx});
 });
 assert.ok(meshes.length);
 let shirt,apron,maxStow=0,maxBrief=0,maxStowAt;
 const fore=bone('lowerarml'),palm=bone('palml'),upper=bone('upperarml');
 const wristQ=new T.Quaternion(),wristDir=new T.Vector3(),wristBase=new T.Vector3();
 const wristPeak={flex:0,side:0,elbowAbove:-Infinity,speed:0,angularSpeed:0};
 const relativeQ=new T.Quaternion(),lastRelativeQ=new T.Quaternion(),foreQ=new T.Quaternion();
 let lastWrist=null,lastPhase=null;
 function wrist(life,phase){
  if(!fore||!palm||!upper)throw Error('Missing left arm bones');
  palm.getWorldPosition(wristDir);
  const pos=wristDir.clone();
  relativeQ.copy(fore.getWorldQuaternion(foreQ)).invert().multiply(palm.getWorldQuaternion(wristQ));
  if(lastWrist&&lastPhase===phase){
   const angularSpeed=relativeQ.angleTo(lastRelativeQ)*180/Math.PI;
   if(angularSpeed>wristPeak.angularSpeed){wristPeak.angularSpeed=angularSpeed;wristPeak.angularSpeedAt=[life.t,phase,life.stow??0];}
   const speed=pos.distanceTo(lastWrist);
   if(speed>wristPeak.speed){wristPeak.speed=speed;wristPeak.speedAt=[life.t,phase,life.stow??0];}
  }
  lastWrist=pos;lastPhase=phase;lastRelativeQ.copy(relativeQ);
  wristDir.sub(fore.getWorldPosition(wristBase)).normalize()
   .applyQuaternion(palm.getWorldQuaternion(wristQ).invert());
  const flex=Math.abs(Math.atan2(wristDir.z,wristDir.y))*180/Math.PI;
  const side=Math.abs(Math.atan2(wristDir.x,wristDir.y))*180/Math.PI;
  const elbowAbove=fore.getWorldPosition(wristBase).y-upper.getWorldPosition(wristDir).y;
  for(const [key,value] of Object.entries({flex,side,elbowAbove}))
   if(value>wristPeak[key]){wristPeak[key]=value;wristPeak[key+'At']=[life.t,phase,life.stow??0];}
 }
 function check(life,phase){
  let deepest=0;
  avatar.update({...opts,life});hands.update(life,opts.dt,false,root.userData.juiceThumb);
  root.userData.juicePost?.(life);root.updateMatrixWorld(true);
  wrist(life,phase);
  torso.getWorldScale(scale);frame.makeScale(scale.x,scale.y,scale.z).multiply(inv.copy(torso.matrixWorld).invert());
  shirt??=shell(T,root.getObjectByName('outfit-baked'),frame);
  if(!apron){
   const m=root.getObjectByName('outfit-apron'),pos=m.geometry.attributes.position,index=m.geometry.index;
   const verts=Array.from({length:pos.count},(_,i)=>m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld).applyMatrix4(frame));
   const faces=[];
   for(let i=0;i<(index?index.count:pos.count);i+=3){
    const tri=new T.Triangle(...[0,1,2].map(j=>verts[index?index.getX(i+j):i+j]));
    faces.push({tri,b:new T.Box3().setFromPoints([tri.a,tri.b,tri.c])});
   }
   const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,-1)),hit=new T.Vector3();
   apron={depth(v){
    ray.origin.set(v.x,v.y,100);let z=-Infinity;
    for(const {tri,b} of faces)if(v.x>=b.min.x&&v.x<=b.max.x&&v.y>=b.min.y&&v.y<=b.max.y&&ray.intersectTriangle(tri.a,tri.b,tri.c,false,hit))z=Math.max(z,hit.z);
    return Number.isFinite(z)&&shirt.depth(v)>0&&v.z<z ? z-v.z : 0;
   }};
  }
  for(const {m,idx} of meshes)for(const [i,name] of idx){
   m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld).applyMatrix4(frame);
   if(v.y>8)continue; // Above the armhole the shoulder joins the shirt.
   for(const [layer,d] of [['shirt',shirt.depth(v)],['apron',apron.depth(v)]]){
    deepest=Math.max(deepest,d);
    const key=phase+' '+name+' '+layer;
    if(d>(peak[key]?.d||0))peak[key]={d,t:life.t,stow:life.stow??0,xyz:v.toArray().map(n=>+n.toFixed(1))};
   }
  }
  return deepest;
 }
 // Set HOME3D_JUICE_STOP_HZ=60 to test a stop on every rendered frame.
 // Warm the pose history before each seek, including the final half-second.
 const stopHz=Number(process.env.HOME3D_JUICE_STOP_HZ||0);
 const stops=process.env.HOME3D_JUICE_STOPS?process.env.HOME3D_JUICE_STOPS.split(',').map(Number):stopHz>0?Array.from({length:Math.floor(52*stopHz)+1},(_,i)=>i/stopHz):
  [.7,3,7.5,9.5,15,18,20.5,22.5,26,28,33,39.5,41.5,44.5];
 for(const stop of [null,...stops]){
  const life={...spot,id:'juice',choreography:true,weight:1,t:0};
  const end=stop??52,first=stopHz>0&&stop!==null?Math.max(0,Math.round(end*60)-30):0;
  for(let f=first;f<=Math.round(end*60);f++){
   life.t=f/60;life.weight=ease(1.6*life.t);
   if(stop===null)check(life,'active');else {avatar.update({...opts,life});hands.update(life,opts.dt,false,root.userData.juiceThumb);root.userData.juicePost?.(life);wrist(life,'before stop '+stop);}
  }
  if(stop!==null){
   const blender=root.getObjectByName('life-juice-blender'),last=blender.getWorldPosition(new T.Vector3());
   let brief=0;
   for(let f=0;f<=Math.ceil(STOW*60);f++){
    life.stow=Math.min(STOW,f/60);
    const d=check(life,'stop '+stop);
    brief=d>1?brief+1:0;maxBrief=Math.max(maxBrief,brief/60);
    const next=blender.getWorldPosition(new T.Vector3());
    const jump=next.distanceTo(last);
    if(jump>maxStow){maxStow=jump;maxStowAt=[stop,life.stow];}
    last.copy(next);
   }
  }
 }
 const worst=Object.entries(peak).sort((a,b)=>b[1].d-a[1].d);
 t.diagnostic(JSON.stringify(worst.slice(0,12)));
 const depth=(layer,phase)=>Math.max(0,...worst.filter(([k])=>k.endsWith(layer)&&k.startsWith(phase)).map(([,p])=>p.d));
 t.diagnostic(JSON.stringify({shirt:depth('shirt','active'),apron:depth('apron','active'),
  stopShirt:depth('shirt','stop'),stopApron:depth('apron','stop'),maxStow,maxStowAt,maxBrief}));
 t.diagnostic('left wrist '+JSON.stringify(wristPeak));
 assert.ok(wristPeak.flex<=45,'left wrist flexion/extension '+wristPeak.flex);
 assert.ok(wristPeak.side<=25,'left wrist sideways '+wristPeak.side);
 assert.ok(wristPeak.elbowAbove<=0,'left elbow above shoulder '+wristPeak.elbowAbove);
 // 0c49b7a maxima for drawn wrist displacement and relative rotation at 60 Hz.
 assert.ok(wristPeak.speed<=2.008651,'left wrist cm/frame '+wristPeak.speed);
 assert.ok(wristPeak.angularSpeed<=37.366766,'left wrist degrees/frame '+wristPeak.angularSpeed);
 assert.ok(maxBrief<=.2,'shirt exit lasts '+maxBrief+' s');
 assert.ok(maxStow<5,'blender stow jump '+maxStow);
 assert.deepEqual(worst.filter(([,p])=>p.d>1),[]);
});
