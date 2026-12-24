#!/usr/bin/env node
// Is the family in the picture? The 全家 camera (camera_choice.js) over the real dog brain and the 4C
// walls and furniture: living room, dining area and kitchen, 10 seeds each, 30 s each.
// HOME3D_THREE_MODULE=/path/to/three.module.js node tools/living_check.mjs [--json]
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
if(!threePath)throw new Error('Set HOME3D_THREE_MODULE to the local Three module');
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(pathToFileURL(threePath).href)},shortCircuit:true};return n(s,c);}`));
const {createChoiceView}=await import('../docs/camera_choice.js');
const {wallFraction}=await import('../docs/fpv_orbit.js');
const {createNav}=await import('../docs/fpv_nav.js');
const {makeDogBrain}=await import('../docs/dog_brain.js');
const {boxEntry}=await import('../docs/fpv_workout_view.js');

const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const walls=[...M.walls,...M.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
const xs=M.rooms.flatMap(r=>r.points.map(p=>p[0])), ys=M.rooms.flatMap(r=>r.points.map(p=>p[1]));
const cx=(Math.min(...xs)+Math.max(...xs))/2, cy=(Math.min(...ys)+Math.max(...ys))/2;
const inRoom=(x,y,room)=>room.points.reduce((inside,[ax,ay],i)=>{
  const [bx,by]=room.points.at(i-1);
  return (ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax?!inside:inside;
},false);
const boxes=M.furniture.filter(f=>f.w&&f.h&&f.d&&!f.hidden&&f.visible!==false&&!['dog','shower'].includes(f.category)).map(f=>{
  const c=Math.abs(Math.cos(f.angle||0)),s=Math.abs(Math.sin(f.angle||0)),w=(f.w*c+f.d*s)/2,d=(f.w*s+f.d*c)/2,e=f.elev||0;
  return {min:{x:f.x-cx-w,y:e,z:f.y-cy-d},max:{x:f.x-cx+w,y:e+f.h,z:f.y-cy+d}};
});
const nav=createNav(M,()=>M.furniture);
// The page's third-person lens: 73 degrees, on a 1376x1032 screen.
const TAN=Math.tan(73*Math.PI/360), ASPECT=1376/1032, DT=1/30, SECONDS=30;
const seeded=s=>()=>{s=s+0x6d2b79f5|0;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296;};

const dogPoints=d=>{
  const low=/sleep|down|lie|rest/.test(d.state), sit=d.state==='sit', e=d.elevation||0, c=Math.cos(d.heading??0), s=Math.sin(d.heading??0);
  const x=d.x-cx,z=d.y-cy;
  return [{x:x+24*c,y:e+(low?18:sit?44:40),z:z+24*s},{x,y:e+(low?12:sit?24:28),z}];
};
function seen(eye,aim,p){
  let fx=aim.x-eye.x,fy=aim.y-eye.y,fz=aim.z-eye.z;const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
  const r=Math.hypot(fx,fz)||1,rx=-fz/r,rz=fx/r,ux=-rz*fy,uy=rz*fx-rx*fz,uz=rx*fy;
  const x=p.x-eye.x,y=p.y-eye.y,z=p.z-eye.z,ahead=x*fx+y*fy+z*fz;
  const frame=ahead>10&&Math.abs(x*rx+z*rz)<=ahead*TAN*ASPECT&&Math.abs(x*ux+y*uy+z*uz)<=ahead*TAN;
  if(!frame)return {frame,open:false};
  const far=Math.hypot(x,y,z);
  const hidden=boxes.some(b=>!(p.x>b.min.x&&p.x<b.max.x&&p.y>b.min.y&&p.y<b.max.y&&p.z>b.min.z&&p.z<b.max.z)&&boxEntry(b,eye,x/far,y/far,z/far)<far-6);
  return {frame,open:!hidden};
}

export function run(match,seed){
  const room=M.rooms.find(r=>match.test(r.name)), random=seeded(seed*97+room.name.length);
  const bx=room.points.map(p=>p[0]),by=room.points.map(p=>p[1]);
  const spot=()=>{for(let i=0;i<4000;i++){
    const x=Math.min(...bx)+random()*(Math.max(...bx)-Math.min(...bx)), y=Math.min(...by)+random()*(Math.max(...by)-Math.min(...by));
    if(inRoom(x,y,room)&&nav.free(x,y))return {x,y};
  }throw new Error('no free spot in '+room.name);};
  const open=(a,b)=>wallFraction(walls,a,b.x-a.x,b.y-a.y)>=1;
  const near=from=>{for(let i=0;i<60;i++){const p=spot(),d=Math.hypot(p.x-from.x,p.y-from.y);if(d>60&&d<320&&open(from,p))return p;}return spot();};
  const start=spot(), goal=near(start), yaw=random()*Math.PI*2;
  const brain=makeDogBrain(M,structuredClone(M.furniture),{seed:'living-'+seed});
  // Both dogs come to him, then are on their own.
  const ids=brain.poses.slice(0,2).map(d=>d.id);
  for(const id of ids)brain.playMove(id,near(start),130,{});
  for(let t=0;t<25;t+=DT)brain.update(DT);
  for(const id of ids)brain.playEnd(id);
  const view=createChoiceView({
    clear:(x,z,dx,dz)=>wallFraction(walls,{x:x+cx,y:z+cy},dx,dz),
    inside:(x,z)=>M.rooms.some(r=>inRoom(x+cx,z+cy,r)),
    boxes:()=>boxes,cx,cy,storage:null
  });
  const owner={x:0,z:0,head:{x:0,y:158,z:0},fx:0,fz:1};
  const scene={owner,dogs:null,tan:TAN,aspect:ASPECT};
  const eye={x:0,y:0,z:0},aim={x:0,y:0,z:0},last={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const out={room:room.name,seed,together:0,frame:0,open:0,owner:0,dog:0,dogFrame:0,cuts:0};
  let key='';
  const at={x:start.x,y:start.y};
  for(let t=0;t<SECONDS;t+=DT){
    brain.update(DT);
    // Ten seconds standing, up to ten walking to another spot in the room, then standing again.
    const gap=Math.hypot(goal.x-at.x,goal.y-at.y),walking=t>=10&&t<20&&gap>1;
    let fx=Math.cos(yaw),fz=Math.sin(yaw);
    if(walking){const step=Math.min(gap,60*DT);fx=(goal.x-at.x)/gap;fz=(goal.y-at.y)/gap;at.x+=fx*step;at.y+=fz*step;}
    owner.x=at.x-cx;owner.z=at.y-cy;owner.fx=fx;owner.fz=fz;owner.head.x=owner.x;owner.head.z=owner.z;
    scene.dogs=brain.poses.slice(0,2);
    const want=view.tick(DT,'family',scene);
    Object.assign(eye,want.eye);Object.assign(aim,want.aim);
    if(want.key!==key){if(key)out.cuts++;key=want.key;}
    view.glide(DT,want.key,eye,aim,last.eye,last.aim);
    Object.assign(last.eye,eye);Object.assign(last.aim,aim);
    // The first second is the glide in from wherever the lens was.
    if(t<1)continue;
    const mates=scene.dogs.filter(d=>inRoom(d.x,d.y,room)&&open(at,d));
    if(!mates.length)continue;
    const him=[{x:owner.x,y:158,z:owner.z},{x:owner.x,y:100,z:owner.z}].map(p=>seen(eye,aim,p));
    const them=mates.flatMap(d=>dogPoints(d).map(p=>seen(eye,aim,p)));
    out.together++;
    out.owner+=him.every(s=>s.frame);
    out.dog+=them.length/2;
    for(let i=0;i<them.length;i+=2)out.dogFrame+=them[i].frame&&them[i+1].frame;
    out.frame+=[...him,...them].every(s=>s.frame);
    out.open+=[...him,...them].every(s=>s.open);
  }
  return out;
}

export function measure(seeds=10){
  return [['客廳',/客廳/],['餐廳',/餐廳/],['廚房',/廚房/]].map(([label,match])=>{
    const runs=Array.from({length:seeds},(_,i)=>run(match,i+1));
    const sum=k=>runs.reduce((n,r)=>n+r[k],0), share=(a,b)=>b?Math.round(a/b*1000)/10:null;
    const each=runs.filter(r=>r.together).map(r=>share(r.frame,r.together));
    return {room:label,seconds:Math.round(sum('together')*DT),all:share(sum('frame'),sum('together')),worstSeed:each.length?Math.min(...each):null,
      owner:share(sum('owner'),sum('together')),dogs:share(sum('dogFrame'),sum('dog')),unhidden:share(sum('open'),sum('together')),cuts:sum('cuts'),each};
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=measure();
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows,null,1));
  else for(const r of rows)console.log(`${r.room}: all in frame ${r.all}% of ${r.seconds}s together (worst seed ${r.worstSeed}%), him ${r.owner}%, dogs ${r.dogs}%, none behind furniture ${r.unhidden}%, view changes ${r.cuts}, seeds [${r.each.join(' ')}]`);
}
