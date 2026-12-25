import {pathToFileURL} from 'node:url';
import * as E from '../docs/avatar_exercise.js';
import {envelope,rateView} from '../docs/fpv_workout_view.js';
import {followPose} from '../docs/fpv_orbit.js';
const {createFormView}=await import(process.env.CAMERA_MODULE ? pathToFileURL(process.env.CAMERA_MODULE).href : '../docs/fpv_workout.js');
const moves=[...new Map(['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA'].flatMap(k=>E[k]).map(m=>[m.id,m])).values()];
const point={x:0,y:0},origin={x:0,y:0,z:0},tan=Math.tan(73*Math.PI/360);
const results=[];
for(const aspect of [4/3,3/4])for(const input of [{},{yaw:.3},{scale:1.2},{pitch:.6}]){
  const orbit={yaw:0,pitch:0,scale:1,...input};
  const view=createFormView();
  let last=null,maxJump=0,maxOut=0;const clips=[];
  for(const m of moves){
    const normal=followPose({point,yaw:0,orbit,walls:[],smartCamera:true});
    const state={active:true,move:m.id,pose:E.movePose(E.makePose(),m,0)};
    const body=envelope(m.id).points.map(p=>({x:-p.s,y:p.u,z:-p.f}));
    for(let i=0;i<120;i++){
      const v=view.frame(normal,{state,dt:1/60,point,origin,yaw:0,orbit,clip:()=>1,aspect,tan});
      if(last)maxJump=Math.max(maxJump,Math.hypot(v.dx-last.dx,v.y-last.y,v.dz-last.dz));
      last=v;
    }
    const v=last;
    // Project onto the actual viewport, without the rateView safety margins.
    const e=[v.dx,v.y,v.dz],t=[v.targetX,v.targetY,v.targetZ];
    const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
    const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
    const f=norm(t.map((x,i)=>x-e[i])),r=norm([-f[2],0,f[0]]);
    const u=[-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]];
    const outside=body.map(p=>{const d=[p.x-e[0],p.y-e[1],p.z-e[2]],z=dot(d,f);
      return z<=0||Math.abs(dot(d,r))>z*tan*aspect||Math.abs(dot(d,u))>z*tan;});
    if(outside.some(Boolean))clips.push({move:m.id,points:outside.filter(Boolean).length,total:body.length});
    maxOut=Math.max(maxOut,rateView({eye:{x:v.dx,y:v.y,z:v.dz},target:{x:v.targetX,y:v.targetY,z:v.targetZ},body,tan,aspect,boxes:[]}).out);
  }
  results.push({aspect,input,maxJump,maxOut,clips});
}
console.log(JSON.stringify(results,null,2));
