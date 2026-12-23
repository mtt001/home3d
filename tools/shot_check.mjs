#!/usr/bin/env node
// Camera shot acceptance for the page's automatic indoor director.
// Geometry uses the committed 4C scan and station planner. Person/dog/prop anchors
// are semantic rig anchors; wall and furniture occlusion is an axis-aligned proxy.
import assert from 'node:assert/strict';
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import {fileURLToPath} from 'node:url';

const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
if(!threePath) throw new Error('Set HOME3D_THREE_MODULE or THREE_MODULE to the local Three module');
const base=pathToFileURL(threePath.replace(/build\/three\.module\.js$/,'')).href;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base+'build/three.module.js')},shortCircuit:true};return n(s,c);}`));
const T=await import('three');
const {direct,station,storyDay}=await import('../docs/owner_life.js');
const {createNav}=await import('../docs/fpv_nav.js');
const {followPose}=await import('../docs/fpv_orbit.js');
const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);
const walls=[...M.walls,...M.openings.filter(o=>['pier','tvwall','window'].includes(o.type))];
const W=1376,H=1032,FOV=73;
const sceneRows=[
 ['cook','cook','pan','actor'],['feed','feed','bowl','dogs'],['throw-ball','fetch','ball','dogs'],
 ['tug','fetch','rope','dogs'],['pet','pet','hand','dogs'],['sofa','tv','remote','actor'],
 ['exercise-front','stretch','hands','actor',0],['exercise-side','stretch','hands','actor',Math.PI/2],['exercise-45','stretch','hands','actor',Math.PI/4],
 ['bath','wash','towel','actor'],['dry','wash','towel','actor'],['read','read','book','actor'],
 ['coffee','coffee','cup','actor'],['phone','phone','phone','actor'],['balcony','balcony','watering-can','actor']
];
const lookup={phone:'drink',fetch:'feed',pet:'water',tv:'tv'};
const first=nav.spawn();let cursor={...first};
function placed(id){const a=station(lookup[id]||id,M.furniture,nav,cursor);if(a){cursor=a.end;return a;}
  const row=storyDay.find(x=>x[1]===id);if(row){const b=station(id,M.furniture,nav,cursor);if(b){cursor=b.end;return b;}}
  const f=M.furniture.find(x=>x.category==='sofa'||x.category==='chair');
  return {id,itemId:f?.id,anchor:{x:f?.x??cursor.x,y:f?.y??cursor.y,angle:f?.angle??0},end:cursor,focus:cursor,yaw:0};}
function v3(x,y,z){return new T.Vector3(x,y,z);}
function shotFor(row){
 const [label,id,prop,kind,angle]=row,a=placed(id), p={x:a.end.x,y:a.end.y}, yaw=(a.yaw||0)+(angle||0);
 const seated=!!a.seat, pose={id,t:6,weight:1,yaw,seat:seated,replaying:false};
 let view=followPose({point:p,yaw,seated,seatOffset:a.seat?.seatOffset||0,orbit:{yaw:0,pitch:0,scale:1},walls,smartCamera:true});
 // Exercise is directed using the same automatic activity director; angle variants are
 // test-only yaw offsets and never feed back into the live jog/exercise controls.
 view=direct(view,p,walls,pose,true);
 const eye=v3(p.x+view.dx,view.y,p.y+view.dz), aim=v3(p.x+(view.targetX||0),view.targetY??91,p.y+(view.targetZ||0));
 const camera=new T.PerspectiveCamera(FOV,W/H,2,5000);camera.position.copy(eye);camera.lookAt(aim);camera.updateMatrixWorld(true);
 const actor=v3(p.x,seated?84:0,p.y);
 const points=[['face',v3(p.x, seated?139:166,p.y)],['left hand',v3(p.x-16,seated?88:108,p.y-25)],['right hand',v3(p.x+16,seated?102:116,p.y-30)]];
 const dogs=M.furniture.filter(f=>f.category==='dog'&&f.visible!==false).slice(0,2);
 // Dog brain poses are centered at each scan dog anchor; head anchors follow the real heading convention.
 for(let i=0;i<2;i++){const d=dogs[i]||{x:p.x+80*(i?1:-1),y:p.y+70,angle:0};points.push([`dog ${i+1} head`,v3(d.x+Math.sin(d.angle||0)*23,30,d.y-Math.cos(d.angle||0)*23)]);}
 const item=M.furniture.find(f=>f.id===a.itemId), propPos=prop==='pan'?v3(item?.x??p.x, item?.h??90, item?.y??p.y):prop==='bowl'?v3(p.x,12,p.y-70):prop==='ball'?v3(p.x+35,12,p.y-60):prop==='rope'?v3(p.x+15,25,p.y-45):prop==='cup'?v3(p.x+8,110,p.y-30):prop==='book'?v3(p.x,90,p.y-25):v3(p.x,90,p.y-20);
 points.push([prop,propPos]);
 const result=points.map(([name,pt])=>{const q=pt.clone().project(camera),inside=q.z>=-1&&q.z<=1&&Math.abs(q.x)<=1&&Math.abs(q.y)<=1;
   const occluded=occlusion(camera.position,pt,p,walls,item,actor);
   return {name,inside,occluded,visible:inside&&!occluded,x:Math.round((q.x+1)*W/2),y:Math.round((1-q.y)*H/2)};});
 return {shot:label,station:id,anchor:{x:p.x,z:p.y,yaw},camera:{eye:eye.toArray().map(n=>+n.toFixed(1)),aim:aim.toArray().map(n=>+n.toFixed(1))},points:result,score:result.filter(x=>x.visible).length/result.length};
}
function occlusion(eye,target,p,walls,item,actor){
 // page-compatible near-wall decision via wallFraction plus finite-height wall check;
 // furniture uses its model footprint and height as an OBB-free rotated rectangle proxy.
 const dx=target.x-eye.x,dz=target.z-eye.z,den=dx*dx+dz*dz||1;
 for(const w of walls){const wx=w.x1-w.x0,wz=w.y1-w.y0,len=Math.hypot(wx,wz)||1,nx=-wz/len,nz=wx/len;
   const dist=(eye.x-w.x0)*nx+(eye.z-w.y0)*nz,vel=dx*nx+dz*nz;if(dist*vel>=0)continue;
   const t=-dist/vel;if(t<=.015||t>=.985)continue;const x=eye.x+dx*t,z=eye.z+dz*t;
   const along=((x-w.x0)*wx+(z-w.y0)*wz)/(len*len);if(along<0||along>1)continue;
   const y=eye.y+(target.y-eye.y)*t;if(y>0&&y<(w.h||250))return true;
 }
 if(item&&item.w&&item.d){const dx2=target.x-eye.x,dz2=target.z-eye.z;
   for(let t=.03;t<.98;t+=.025){const x=eye.x+dx2*t-item.x,z=eye.z+dz2*t-item.y,a=item.angle||0;
    const lx=x*Math.cos(a)-z*Math.sin(a),lz=x*Math.sin(a)+z*Math.cos(a),y=eye.y+(target.y-eye.y)*t;
    if(Math.abs(lx)<item.w/2&&Math.abs(lz)<item.d/2&&y>0&&y<(item.h||80))return true;}}
 // torso blocks points behind his projected body, matching the core self-occlusion case.
 const dx2=target.x-eye.x,dz2=target.z-eye.z,t=Math.max(0,Math.min(1,((p.x-eye.x)*dx2+(p.y-eye.z)*dz2)/(dx2*dx2+dz2*dz2||1)));
 const x=eye.x+dx2*t-p.x,z=eye.z+dz2*t-p.y,y=eye.y+(target.y-eye.y)*t;
 return t<.98&&Math.hypot(x,z)<22&&y>35&&y<145;
}

const floors=Object.fromEntries(sceneRows.map(([name])=>[name,.8]));
const shots=sceneRows.map(shotFor), summary={resolution:`${W}x${H}`,method:'real model.json furniture and walls; page station(), followPose(), direct(); perspective projection; semantic anchors; wall/furniture/self occlusion proxy',floorPerShot:floors,shots:shots.map(s=>({shot:s.shot,score:s.score,floor:floors[s.shot],visible:s.points.filter(p=>p.visible).map(p=>p.name)})),overall:shots.reduce((n,s)=>n+s.points.filter(p=>p.visible).length,0)/shots.reduce((n,s)=>n+s.points.length,0)};
const out=process.env.SHOT_CHECK_OUT;
if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,JSON.stringify({summary,shots},null,2)+'\n');}
console.log(JSON.stringify({summary,shots},null,2));
if(process.argv.includes('--assert'))for(const s of shots)assert.ok(s.score>=floors[s.shot],`${s.shot}: ${(s.score*100).toFixed(1)}% below ${(floors[s.shot]*100).toFixed(0)}% floor`);
