import {pathToFileURL} from 'node:url';
export async function make(R){
 const I=p=>import(pathToFileURL(R+'/'+p).href);const {load}=await I('tools/motion_fixture.mjs');const {avatar,THREE:T,bone}=await load();
 const {createBallView}=await I('docs/ball_return_view.js');const {teasePlan,squeezeAt}=await I('docs/ball_squeak.js');
 const ramp=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const V=()=>new T.Vector3();
 const N={palml:'hand',palmr:'hand',lowerarml:'elbow',lowerarmr:'elbow',footl:'foot',footr:'foot',hips:'hip'};
 const B=Object.fromEntries(Object.keys(N).concat(['head','upperarml','upperarmr','lowerlegl','lowerlegr','palmr']).map(n=>[n,bone(n)]));
 const ball={position:V(),scale:new T.Vector3(1,1,1),rotation:new T.Euler(),visible:false};
 const game={lead:'dog',phase:'',age:0,squeeze:0,ball:()=>null};
 const rig={userData:{ballSocket:new T.Object3D()}};
 const view=createBallView({T,ball,game,fpv:{get playHand(){return avatar.playHand;}},groups:new Map([['dog',rig]]),cx:0,cy:0,ramp,GIVE_TIME:1.75,GIVE_LATER:.6});
 const S={x:800,z:250,yaw:0,walk:false,dist:0,from:{x:800,z:250},dog:V().set(850,35,180),land:{x:800,z:100},plan:teasePlan(true,2),visible:true,extra:{},gone:false};
 let last=null;
 function sample(){avatar.root.updateMatrixWorld(true);const o={};for(const n in N)o[n]=B[n].getWorldPosition(V());o.hq=B.head.getWorldQuaternion(new T.Quaternion());const a=B.upperarmr.getWorldPosition(V()).sub(B.upperarml.getWorldPosition(V()));o.chest=Math.atan2(a.z,-a.x);o.root=avatar.root.position.clone();o.face=-avatar.root.rotation.y;return o;}
 const lockLen=['l','r'].map(s=>B['lowerleg'+s].getWorldPosition(V()).distanceTo(B['foot'+s].getWorldPosition(V())));
 let weight=0;
 function frame(dt){
  const p=game.phase;if(p)game.age+=dt;game.squeeze=p==='tease'?squeezeAt(S.plan,game.age):0;
  const a=game.age;
  if(p==='throw'){const t=Math.min(1,a/.94);const h=Math.max(0,38*(1-t/.62)+19*Math.sin(Math.PI*Math.min(1,t/.62)));const k=1-(1-t)**1.45;game.ball=()=>({bounce:{x:S.from.x+(S.land.x-S.from.x)*.88,y:S.from.z+(S.land.z-S.from.z)*.88},x:S.from.x+(S.land.x-S.from.x)*k,y:S.from.z+(S.land.z-S.from.z)*k,height:3.7+h,weight:0});}else game.ball=()=>null;
  let g;const w=p==='tease'?ramp(a/.35):p==='ready'?1:p==='throw'?ramp(1-a/.55):0;
  if(p&&w)g={phase:p,squeeze:game.squeeze,age:a,bend:0,weight:w,target:S.dog.clone(),normal:null};
  view.track(p,a,g);view.tick(dt);if(!p&&view.gesture)g=view.gesture;
  if(S.gesture)g=S.gesture(dt)??undefined;
  if(S.walk){const v=106*dt;S.x+=Math.sin(S.yaw)*v;S.z-=Math.cos(S.yaw)*v;S.dist+=v;}
  avatar.update({floorWalk:S.walk,freeWalk:true,visible:S.visible,x:S.x,z:S.z,yaw:S.yaw,walking:S.walk,walkDistance:S.dist,dt,play:S.walk&&!g?.ballReturning?null:g,dogs:S.dogs??[{x:S.dog.x,y:S.dog.z}],lookAt:null,...S.extra});
  if(!S.visible){last=null;return null;}
  view.render(dt);
  const o=sample();const r={o,ball:ball.position.clone(),ballOn:ball.visible,gap:null,leg:Math.max(...['l','r'].map((s,i)=>Math.abs(B['lowerleg'+s].getWorldPosition(V()).distanceTo(B['foot'+s].getWorldPosition(V()))-lockLen[i])))};
  const grip=avatar.playHand?.localToWorld(V().set(0,.24,0));if(grip)r.gap=ball.position.distanceTo(grip);
  if(last){const d={};for(const n in N)d[n]=o[n].distanceTo(last[n]);d.head=o.hq.angleTo(last.hq)*180/Math.PI;d.chest=Math.abs(Math.atan2(Math.sin(o.chest-last.chest),Math.cos(o.chest-last.chest)))*180/Math.PI;r.d=d;}
  last=o;return r;
 }
 const set=p=>{game.phase=p;game.age=0;};
 return {T,avatar,bone,B,S,game,view,ball,frame,set,cancel(){game.phase='';view.stop();},cut(){last=null;},sample,teasePlan};
}
export class Worst{constructor(){this.m={};}
 add(tag,r,t){if(!r?.d)return;for(const k in r.d){const key=k==='palmr'?'handR':k==='palml'?'handL':/arm/.test(k)?'elbow':/foot/.test(k)?'foot':k;const q=(this.m[tag]??={});if(!q[key]||r.d[k]>q[key][0])q[key]=[r.d[k],t];}}
 print(pre){for(const t in this.m)console.log(pre+t.padEnd(22),Object.entries(this.m[t]).map(([k,[v,a]])=>k+' '+v.toFixed(1)+'@'+a.toFixed(2)).join('  '));}}
