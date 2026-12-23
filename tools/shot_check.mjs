#!/usr/bin/env node
// Deterministic activity staging through the same station, exercise planner, activity
// director and dog brain used by the page. Furniture geometry comes from the 4C model.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
if(!threePath)throw new Error('Set HOME3D_THREE_MODULE or THREE_MODULE to the local Three module');
const base=pathToFileURL(threePath.replace(/build\/three\.module\.js$/,'')).href;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base+'build/three.module.js')},shortCircuit:true};return n(s,c);}`));
const T=await import('three');
const {direct,station}=await import('../docs/owner_life.js');
const {createNav}=await import('../docs/fpv_nav.js');
const {followPose}=await import('../docs/fpv_orbit.js');
const {exerciseSpots}=await import('../docs/fpv_workout.js');
const {makeDogBrain}=await import('../docs/dog_brain.js');
const {fitActivityShot}=await import('../docs/activity_camera.js');
const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const furniture=structuredClone(M.furniture),nav=createNav(M,()=>furniture);
const walls=[...M.walls,...M.openings.filter(o=>['pier','tvwall','window'].includes(o.type))];
const W=1376,H=1032,FOV=73;
const rows=[['cook','cook','pan'],['feed','feed','bowl'],['throw-ball','feed','ball'],['tug','feed','rope'],['pet','water','hand'],['sofa','tv','remote'],['exercise-front','stretch','hands',0],['exercise-side','stretch','hands',Math.PI/2],['exercise-45','stretch','hands',Math.PI/4],['bath','wash','towel'],['dry','wash','towel'],['read','read','book'],['coffee','coffee','cup'],['phone','drink','phone'],['balcony','balcony','watering-can']];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function stage([label,id,prop,exerciseYaw]){
  const start=nav.spawn();
  let a;
  if(label.startsWith('exercise')){const spot=exerciseSpots(M,nav.free,furniture,start.x,start.y,start.yaw||0)[0];if(spot)a={...spot,end:spot};}
  else a=station(id,furniture,nav,start);
  if(!a)throw new Error(`${label}: page staging API could not place activity ${id}`);
  const sceneId=(label==='throw-ball'||label==='tug')?'fetch':label==='pet'?'pet':id;
  const p={x:a.end.x,y:a.end.y},yaw=(a.yaw||start.yaw||0)+(exerciseYaw||0),pose={id:sceneId,t:6,weight:1,yaw,seat:!!a.seat,replaying:false};
  const dogs=makeDogBrain(M,structuredClone(M.furniture));
  // Stage the actual dog actors at this activity through their navigation API.
  // This models companions joining the active scene; no scan-dog coordinates are copied.
  dogs.poses.slice(0,2).forEach((d,i)=>dogs.playMove(d.id,{x:p.x+(i?70:-70),y:p.y+45},130,{shot:label}));
  for(let s=0;s<36;s+=.05)dogs.update(.05);
  const liveDogs=dogs.poses.filter(d=>furniture.some(f=>f.id===d.id));
  const view=direct(followPose({point:p,yaw,seated:!!a.seat,seatOffset:a.seat?.seatOffset||0,orbit:{yaw:0,pitch:0,scale:1},walls,smartCamera:true}),p,walls,pose,true);
  const eye=new T.Vector3(p.x+view.dx,view.y,p.y+view.dz),aim=new T.Vector3(p.x+(view.targetX||0),view.targetY??91,p.y+(view.targetZ||0));
  const camera=new T.PerspectiveCamera(FOV,W/H,2,5000);camera.position.copy(eye);camera.lookAt(aim);camera.updateMatrixWorld(true);
  const actor=new T.Vector3(p.x,a.seat?84:0,p.y),points=[['face',new T.Vector3(p.x,a.seat?139:166,p.y)],['left hand',new T.Vector3(p.x-16,a.seat?88:108,p.y-25)],['right hand',new T.Vector3(p.x+16,a.seat?102:116,p.y-30)]];
  for(let i=0;i<2;i++){const d=liveDogs[i];if(d)points.push([`dog ${i+1} head`,new T.Vector3(d.x+Math.sin(d.heading||0)*23,30,d.y-Math.cos(d.heading||0)*23)]);}
  const item=furniture.find(f=>f.id===a.itemId),dx=Math.sin(yaw),dz=-Math.cos(yaw),handY=a.seat?98:112;
  const propPoint=prop==='pan'&&item?new T.Vector3(item.x,item.h||90,item.y):prop==='bowl'?new T.Vector3(p.x+dx*42,12,p.y+dz*42):prop==='ball'?new T.Vector3(p.x+dx*48,12,p.y+dz*48):prop==='rope'?new T.Vector3(p.x+dx*35,25,p.y+dz*35):new T.Vector3(p.x+dx*22,handY,p.y+dz*22);
  points.push([prop,propPoint]);
  const fitted=process.env.SHOT_CHECK_NO_FIT==='1'?view:fitActivityShot(view,{x:p.x,y:0,z:p.y},points.map(([,v])=>({x:v.x,y:v.y,z:v.z})),{fov:FOV,aspect:W/H,dt:1,
    clear:(target,eye)=>hiddenByModel(new T.Vector3(eye.x,eye.y,eye.z),new T.Vector3(target.x,target.y,target.z),p,walls,[])!=='wall'});
  camera.position.set(p.x+fitted.dx,fitted.y,p.y+fitted.dz);camera.lookAt(p.x+fitted.targetX,fitted.targetY,p.y+fitted.targetZ);camera.updateMatrixWorld(true);
  const result=points.map(([name,pt])=>{const q=pt.clone().project(camera),inside=q.z>=-1&&q.z<=1&&Math.abs(q.x)<=1&&Math.abs(q.y)<=1;const blocker=hiddenByModel(camera.position,pt,p,walls,furniture),faded=blocker==='furniture';return{name,inside,occluded:!!blocker,fadeTarget:faded,visible:inside&&(!blocker||faded),x:Math.round((q.x+1)*W/2),y:Math.round((1-q.y)*H/2)};});
  return{shot:label,station:id,actor:{x:p.x,z:p.y,yaw},itemId:a.itemId||null,activeDogCount:liveDogs.length,camera:{eye:camera.position.toArray(),aim:camera.getWorldDirection(new T.Vector3()).multiplyScalar(100).add(camera.position).toArray(),fov:FOV},points:result,score:result.filter(x=>x.visible).length/result.length};
}
function hiddenByModel(eye,target,p,walls,items){
  const dir=new T.Vector3().subVectors(target,eye),len=dir.length();dir.normalize();
  // Match page solid target geometry: finite-height wall segments and rotated furniture
  // envelopes. A clipped/faded target is separately recorded as outside/occluded.
  for(const w of walls){const a=new T.Vector3(w.x0,0,w.y0),b=new T.Vector3(w.x1,0,w.y1),seg=new T.Vector3().subVectors(b,a),rel=new T.Vector3().subVectors(a,eye),den=dir.x*seg.z-dir.z*seg.x;if(Math.abs(den)<1e-8)continue;const ray=(rel.x*seg.z-rel.z*seg.x)/den,u=(rel.x*dir.z-rel.z*dir.x)/den;if(ray<=0||ray>=len||u<0||u>1)continue;const y=eye.y+dir.y*ray;if(y>0&&y<(w.h||250))return 'wall';}
  for(const f of items){if(!f.w||!f.d||f.hidden||f.visible===false)continue;const a=f.angle||0,c=Math.cos(a),s=Math.sin(a);for(let t=12;t<len-10;t+=8){const q=eye.clone().addScaledVector(dir,t),x=q.x-f.x,z=q.z-f.y,lx=x*c+z*s,lz=-x*s+z*c;if(Math.abs(lx)<f.w/2&&Math.abs(lz)<f.d/2&&q.y>0&&q.y<(f.h||80))return 'furniture';}}
  const d=new T.Vector3(target.x-p.x,0,target.z-p.y),e=new T.Vector3(eye.x-p.x,0,eye.z-p.y),t=clamp(e.dot(d)/(d.lengthSq()||1),0,1),q=e.addScaledVector(d,-t);return t<.98&&q.length()<22&&target.y>35&&target.y<145?'owner':false;
}
const shots=rows.map(stage),floors=Object.fromEntries(rows.map(([label])=>[label,.8]));
const summary={resolution:`${W}x${H}`,method:'page station()/exerciseSpots(), followPose(), direct(), live dog brain; model wall/furniture geometry',fov:FOV,floorPerShot:floors,shots:shots.map(s=>({shot:s.shot,score:s.score,floor:floors[s.shot],visible:s.points.filter(p=>p.visible).map(p=>p.name)})),overall:shots.reduce((n,s)=>n+s.points.filter(p=>p.visible).length,0)/shots.reduce((n,s)=>n+s.points.length,0)};
const out=process.env.SHOT_CHECK_OUT;if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,JSON.stringify({summary,shots},null,2)+'\n');}
console.log(JSON.stringify({summary,shots},null,2));if(process.argv.includes('--assert'))for(const s of shots)assert.ok(s.score>=floors[s.shot],`${s.shot}: ${(s.score*100).toFixed(1)}% below 80%`);
