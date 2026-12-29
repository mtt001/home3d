import {fileURLToPath,pathToFileURL} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,direct,storyDay} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {createPartitions} from './camera_occlusion.js';
import {createOperator,prepareFilm,shotOf} from './life_camera.js';
import {lasts} from './life_daily.js';
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);nav.refresh();
const between=createPartitions(M);
const inside=(x,z)=>M.rooms.some(r=>{let b=false;for(let i=0,j=r.points.length-1;i<r.points.length;j=i++){const [a,c]=r.points[i],[d,e]=r.points[j];if((c>z)!==(e>z)&&x<(d-a)*(z-c)/(e-c)+a)b=!b;}return b;});
const boxes=M.furniture.filter(f=>!f.hidden&&f.w&&f.d&&f.h).map(f=>{
 const c=Math.abs(Math.cos(f.angle||0)),s=Math.abs(Math.sin(f.angle||0)),w=(f.w*c+f.d*s)/2,d=(f.w*s+f.d*c)/2;
 return {min:{x:f.x-w,y:f.elev||0,z:f.y-d},max:{x:f.x+w,y:(f.elev||0)+f.h,z:f.y+d}};
});
export function run(fps,ids=storyDay.map(r=>r[1])){
 const op=createOperator({boxes:()=>boxes,between,inside});
 let p=nav.spawn(),eye={x:p.x,y:160,z:p.y},aim={x:p.x,y:110,z:p.y};
 const cam={position:eye,fov:73,zoom:1,aspect:4/3},at={others:[]},metrics=[];
 let prev=null,first=true;
 for(const id of ids){
  const a=station(id,M.furniture,nav,p);if(!a){metrics.push({id,unavailable:true});continue;}
  let cuts=0,peak=0,events=[],t=0,idx=0;
  const sample=(walking,pose)=>{
   prepareFilm(at,1/fps,{x:p.x,z:p.y},!!pose?.seat,walking,pose,a.yaw,[],0,0,cam,aim,{matches:false},!first,false,false,id);
   at.compose=k=>shotOf({direct},pose,pose?.end||p,[],null,k);
   const result=op.tick(at); first=false;
   const e=op.shot.eye;
   const dist=prev?Math.hypot(e.x-prev.x,e.y-prev.y,e.z-prev.z):0;
   peak=Math.max(peak,dist*fps);
   if(result==='cut'){cuts++;events.push([+t.toFixed(2),Math.round(dist),walking?'walk':'activity']);}
   prev={...e};
  };
  while(idx<a.path.length){
   let budget=100/fps;
   while(idx<a.path.length&&budget>0){
    const q=a.path[idx],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
    if(d<=budget){p={...q};budget-=d;idx++;}else{p={x:p.x+dx*budget/d,y:p.y+dy*budget/d};budget=0;}
   }
   sample(true,null);t+=1/fps;
  }
  p={...a.end};t=0;
  const duration=a.lasts||lasts(id)||30;
  for(let i=0;i<Math.ceil(duration*fps);i++){
   t=i/fps;sample(false,{...a,t,weight:1});
  }
  metrics.push({id,cuts,peak:Math.round(peak),events});
 }
 return metrics;
}
if(!process.env.NODE_TEST_CONTEXT&&process.argv[1]===fileURLToPath(import.meta.url)) console.log(JSON.stringify(run(Number(process.argv[2]||30),process.argv.slice(3).length?process.argv.slice(3):undefined),null,1));

const three=process.env.HOME3D_THREE_MODULE;
if(process.env.NODE_TEST_CONTEXT)test('washing after dinner does not jump the lens across the room',{skip:!three},async()=>{
 await import(pathToFileURL(three).href);
 const [,wash]=run(60,['eat','wash']);
 assert.ok(wash.events.every(([,cm])=>cm<300),JSON.stringify(wash));
});
