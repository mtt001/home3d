import {pathToFileURL} from 'node:url';
import * as E from './avatar_exercise.js';
import {envelope,rateView} from './fpv_workout_view.js';
import {followPose} from './fpv_orbit.js';
const {createFormView}=await import(process.env.CAMERA_MODULE ? pathToFileURL(process.env.CAMERA_MODULE).href : './fpv_workout.js');
const moves=[...new Map(['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA'].flatMap(k=>E[k]).map(m=>[m.id,m])).values()];
const point={x:0,y:0},origin={x:0,y:0,z:0},tan=Math.tan(73*Math.PI/360);
const results=[];
for(const aspect of [4/3,3/4])for(const input of [{},{yaw:.3},{scale:1.2},{pitch:.6}]){
  const orbit={yaw:0,pitch:0,scale:1,...input};
  const view=createFormView();
  let last=null,maxJump=0,maxOut=0;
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
    maxOut=Math.max(maxOut,rateView({eye:{x:v.dx,y:v.y,z:v.dz},target:{x:v.targetX,y:v.targetY,z:v.targetZ},body,tan,aspect,boxes:[]}).out);
  }
  results.push({aspect,input,maxJump,maxOut});
}
console.log(JSON.stringify(results,null,2));
