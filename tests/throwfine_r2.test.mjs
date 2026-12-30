import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
const rad=180/Math.PI;
for(const fps of [10,30,60])for(const part of ['wind','release','head','free'])test(part+' geometry at '+fps+' fps',{skip},async()=>{
 const {avatar,THREE:T,bone}=await load();
 const V=()=>new T.Vector3(),p=V(),q=new T.Quaternion(),target=new T.Vector3(850,30,100);
 const at=n=>bone(n).getWorldPosition(V()).sub(avatar.root.position);
 const samples={wind:[],release:[],head:[],tease:[],free:[]};
 for(let i=0;i<Math.ceil(1.9*fps);i++){
  const t=i/fps,phase=t<1.3?'ready':'throw',age=phase==='ready'?t:t-1.3;
  const u=Math.max(0,1-age/.55),weight=phase==='ready'?1:u*u*(3-2*u);
  avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/fps,play:{phase,age,weight,bend:0,target},dogs:[]});
  avatar.root.updateMatrixWorld(true);
  const s=at('upperarmr'),e=at('lowerarmr'),h=at('palmr'),l=at('palml'),hip=at('hips');
  bone('head').getWorldQuaternion(q);
  const f=p.set(0,0,1).applyQuaternion(q),pitch=Math.asin(f.y)*rad;
  const tilt=Math.asin(new T.Vector3(1,0,0).applyQuaternion(q).y)*rad;
  if(phase==='ready'&&age>=.35&&age<=1.15)samples.wind.push({drop:s.y-e.y,out:Math.max(0,e.x-s.x),below:e.y-h.y,
   // How far the elbow is in front (+) of the line from shoulder to hand: an elbow never bends that way.
   ahead:s.z+(h.z-s.z)*(s.y-e.y)/(s.y-h.y)-e.z});
  if(phase==='throw'&&age<.11)samples.release.push({height:h.y,mid:h.x,forward:h.z-s.z});
  if(phase==='ready'&&age>=.35)samples.head.push({pitch,tilt});
  if(phase==='ready'&&age>=.8)samples.free.push({distance:l.distanceTo(hip)});
 }
 if(part==='wind')for(const x of samples.wind){assert.ok(x.drop>=16&&x.out<=15&&x.below>=0&&x.ahead<=1,'wind '+JSON.stringify(x));}
 if(part==='release')for(const x of samples.release){assert.ok(x.height>=90&&x.height<=125&&x.mid>=-5&&x.forward<0,'release '+JSON.stringify(x));}
 if(part==='head')for(const x of samples.head){assert.ok(Math.abs(x.tilt)<=5.1&&x.pitch>=-30.1,'head '+JSON.stringify(x));}
 // From the middle of the pelvis: 25 put the hand inside his belly.
 if(part==='free')for(const x of samples.free){assert.ok(x.distance>=18&&x.distance<=33,'free '+JSON.stringify(x));}
});
for(const fps of [10,30,60])test('tease gaze stays upright at '+fps+' fps',{skip},async()=>{
 const {avatar,THREE:T,bone}=await load(),q=new T.Quaternion(),v=new T.Vector3();
 const target=new T.Vector3(820,30,200);
 for(let i=0;i<2.5*fps;i++){
  const age=i/fps;
  avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/fps,play:{phase:'tease',age,weight:Math.min(1,age/.35),bend:0,target},dogs:[]});
  avatar.root.updateMatrixWorld(true);
  if(age<.35)continue;
  bone('head').getWorldQuaternion(q);
  const pitch=Math.asin(v.set(0,0,1).applyQuaternion(q).y)*rad;
  const tilt=Math.asin(v.set(1,0,0).applyQuaternion(q).y)*rad;
  assert.ok(pitch>=-25.1&&pitch<=-20,'tease pitch '+pitch);
  assert.ok(Math.abs(tilt)<=5.1,'tease tilt '+tilt);
 }
});
