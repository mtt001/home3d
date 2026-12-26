#!/usr/bin/env node
// What the life-mode camera does, frame by frame at 60 fps: eight activities in different rooms and the
// walks between them, with the page's own household routine, routes, director and camera modules.
// Not driven: the avatar, the dogs (so no dog close-ups or dog framing), mesh fading (blocking is
// measured before any fade) and fpv.js itself, whose few lines of glue are repeated here.
// `--before` films with the camera as it was (avoidance, director, family view, glide).
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(pathToFileURL(threePath).href)},shortCircuit:true};return n(s,c);}`));
globalThis.window??={addEventListener(){}};
globalThis.document??={createElement:()=>({style:{}})};
const T=await import('three');
const {createLife,direct,storyAt}=await import('../docs/owner_life.js');
const {createNav}=await import('../docs/fpv_nav.js');
const {followPose,wallFraction,LEVEL}=await import('../docs/fpv_orbit.js');
const {createAvoidance,createPartitions,createLensGuard,createSightline}=await import('../docs/camera_occlusion.js');
const {createGlide}=await import('../docs/camera_glide.js');
const {createFamilyView}=await import('../docs/camera_family.js');
const company=await import('../docs/fpv_company.js');
const {boxEntry}=await import('../docs/fpv_workout_view.js');
const {applyKitchenPhoto}=await import('../docs/kitchen_photo.js');

const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav=createNav(M,()=>M.furniture);
const walls=[...M.walls,...M.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
const boxes=[];
for(const f of M.furniture){
  if(!(f.w&&f.h&&f.d)||f.hidden||f.visible===false||['dog','shower'].includes(f.category))continue;
  const c=Math.abs(Math.cos(f.angle||0)),s=Math.abs(Math.sin(f.angle||0)),x=(f.w*c+f.d*s)/2,z=(f.w*s+f.d*c)/2,y=f.elev||0;
  boxes.push(new T.Box3(new T.Vector3(f.x-x,y,f.y-z),new T.Vector3(f.x+x,y+f.h,f.y+z)));
  boxes.at(-1).id=f.id;
}
const solidWalls=M.walls.map(w=>{
  const t=(w.t||12)/2;
  return new T.Box3(new T.Vector3(Math.min(w.x0,w.x1)-t,0,Math.min(w.y0,w.y1)-t),new T.Vector3(Math.max(w.x0,w.x1)+t,w.h||M.wallHeight,Math.max(w.y0,w.y1)+t));
});
const between=createPartitions(M);
// What is hung up while the page runs, built by the page's own modules.
async function dressing(){
  const scene=new T.Scene();
  const {washOnPole}=await import('../docs/life_chores_rig.js');
  const {installChristmasTree}=await import('../docs/christmas_tree.js');
  const {station}=await import('../docs/owner_life.js');
  washOnPole(T,scene,{...station('takein',M.furniture,nav,nav.spawn()),origin:{x:0,y:0}});
  const tree=new T.Group();tree.name='festive-corner';scene.add(tree);
  installChristmasTree({T,scene:tree,getItems:()=>M.furniture,cx:0,cy:0});
  const {hangingBoxes}=await import('../docs/life_camera.js');
  return hangingBoxes(T,M.furniture,scene);
}
const inFlat=(x,z)=>M.rooms.some(({points})=>{
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [xi,yi]=points[i],[xj,yj]=points[j];
    if((yi>z)!==(yj>z)&&x<(xj-xi)*(z-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
});
// The furniture and walls as meshes, so the page's own see-through can be run on them.
function stage(){
  const roots=[],meshes=[];
  const block=box=>{
    const size=box.getSize(new T.Vector3()),mesh=new T.Mesh(new T.BoxGeometry(size.x,size.y,size.z),new T.MeshBasicMaterial());
    box.getCenter(mesh.position);meshes.push(mesh);return mesh;
  };
  for(const box of boxes){const g=new T.Group();g.userData.id=box.id;g.add(block(box));roots.push(g);}
  for(const box of solidWalls){const wall=block(box);wall.userData.h=box.max.y;roots.push(wall);}
  for(const root of roots)root.updateMatrixWorld(true);
  return {roots,meshes};
}
export const ACTIVITIES=['tv','coffee','desk','eat','bowls','brush','balcony','stretch','feed'];
// No dog brain here: at a meal each dog stands at its bowl, head over it.
export function dogsFor(pose){
  if(pose?.id!=='feed'||!pose.end)return [];
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
  return [-13,14].map(side=>({x:pose.end.x+60*s+side*c,y:pose.end.y-60*c+side*s,heading:Math.atan2(c,-s)}));
}
const FOV=73,TAN=Math.tan(FOV*Math.PI/360),DT=1/60;

export async function run({before=false,camera,activities=ACTIVITIES,stay=30,aspect=1376/1032,latch=true}={}){
  const film=before?null:await import(camera??'../docs/life_camera.js');
  const others=[];
  const operator=before?null:film.createOperator({boxes:()=>[...boxes,...solidWalls],between,inside:inFlat,hanging:()=>hung});
  const start=nav.spawn();
  let point={x:start.x,y:start.y},yaw=start.yaw||0,route=[];
  const clock=()=>Date.UTC(2026,11,26,2,0);   // 10:00 Taipei
  const {station}=await import('../docs/owner_life.js');
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock,begin(id){
    nav.refresh();const next=station(id,M.furniture,nav,point);
    if(!next)return null;
    route=next.path;return next;
  },stop(){route=[];}});
  const avoidance=createAvoidance(T,{obstructed:()=>false}),glide=createGlide();
  const family=createFamilyView({inside:()=>true,boxes:()=>boxes,
    clear:(x,z,dx,dz)=>wallFraction(walls,{x,y:z},dx,dz)});
  const eye=new T.Vector3(point.x,200,point.y+200),aim=new T.Vector3(point.x,100,point.y);
  const lensEye=eye.clone(),lensAim=aim.clone(),head=new T.Vector3();
  const frames=[],orbit={yaw:0,pitch:0,scale:1};
  // Which pieces are see-through, with him swaying as he works (no avatar here).
  const {roots,meshes}=stage(),camera3=new T.PerspectiveCamera(FOV,aspect,1,5000),feet=new T.Vector3(),chest3=new T.Vector3();
  const guard=createLensGuard(T,camera3,()=>roots),sight=createSightline(T,camera3),faded=new Set();
  let held=0,heldAt=null;
  const before3=new T.Vector3();
  let time=0;
  const frame=(label)=>{
    life.tick(DT,true,route.length>0);
    let walking=false;
    for(let left=150*DT;route.length&&left>0;){
      const to=route[0],d=Math.hypot(to.x-point.x,to.y-point.y);
      walking=true;
      if(d>1)yaw=Math.atan2(to.x-point.x,point.y-to.y);
      if(d<=left){point={x:to.x,y:to.y};route.shift();left-=d;}
      else{point={x:point.x+(to.x-point.x)*left/d,y:point.y+(to.y-point.y)*left/d};left=0;}
    }
    if(life.facing!=null)yaw+=Math.atan2(Math.sin(life.facing-yaw),Math.cos(life.facing-yaw))*(1-Math.exp(-DT*6));
    const resting=life.sitting?.seat,stance=life.stance,pose=life.pose;
    const actor=resting||(stance?{x:point.x+stance.dx,y:point.y+stance.dy}:point);
    const seated=!!resting,top=seated?140:172;
    const anchor=pose?{x:actor.x,y:actor.y}:point;
    const directed=v=>company.frame(v,pose,anchor,(p,x,z,s)=>wallFraction(walls,p,x,z,s));
    let cut=false;
    if(operator){
      const did=operator.tick({dt:DT,x:actor.x,z:actor.y,head:top,walking,key:life.activity&&pose?pose.id+':'+(pose.leg??0):null,yaw:life.activity&&pose?pose.yaw??yaw:yaw,eye,aim,still:false,
        tan:TAN,aspect,others:film.companions(others,pose,dogsFor(pose)),
        compose:t=>film.shotOf({direct,frame:company.frame},pose,anchor,walls,(p,x,z,s)=>wallFraction(walls,p,x,z,s),t)});
      cut=did==='cut';
      eye.copy(operator.shot.eye);aim.copy(operator.shot.aim);
    }else{
      const chest=new T.Vector3(actor.x,0,actor.y);
      const lifeSeat=resting&&pose?{x:anchor.x+Math.sin(yaw)*60,y:anchor.y-Math.cos(yaw)*60}:null;
      const follow=offset=>followPose({point:anchor,yaw,seated:!!lifeSeat,safePoint:lifeSeat,smartCamera:true,orbit:{...orbit,yaw:offset},walls});
      const normal=seated?follow(0):avoidance.choose(DT,follow,chest,[],{boxes:[...boxes,...solidWalls],between,off:!!pose&&!walking&&!route.length});
      const standard=direct(normal,anchor,walls,pose);
      const view=pose?directed(standard):standard;
      lensEye.set(anchor.x+view.dx,view.y,anchor.y+view.dz);lensAim.set(anchor.x+view.targetX,view.targetY,anchor.y+view.targetZ);
      const own=['feed','sleep','wake','cook','wash','fridge','balcony','eat','laundry','takein','bed'].includes(pose?.id);
      head.set(actor.x,top-12,actor.y);
      family.tick(DT,{head,fx:Math.sin(yaw),fz:-Math.cos(yaw),dogs:[],tan:TAN,aspect,lens:eye,lensAim:aim,base:lensEye,baseAim:lensAim,atMost:pose?200:Infinity},
        {allowed:!own,moving:walking||!!route.length||!!pose&&pose.weight<.99});
      if(family.on){lensEye.copy(family.shot.eye);lensAim.copy(family.shot.aim);}
      const sceneId=pose?.id,keep=sceneId==='pad'||sceneId==='desk'||sceneId==='wash'||life.scene==='tv'||(life.holding&&sceneId==='coffee');
      glide.tick(DT,lensEye,lensAim,{level:view.level&&!family.on&&!(pose&&!walking&&!route.length)?LEVEL:0,cut:family.cut&&!keep,
        weight:pose&&!family.on&&!keep?pose.weight:0});
      eye.copy(lensEye);aim.copy(lensAim);
    }
    time+=DT;
    let changes=0;
    if(operator){
      camera3.position.copy(eye);camera3.lookAt(aim);camera3.updateMatrixWorld();
      const still=!walking&&!route.length,sway=still?1:0;
      feet.set(actor.x+9*sway*Math.sin(time*2.6),0,actor.y+6*sway*Math.sin(time*1.7));
      chest3.set(feet.x,100,feet.z);
      sight.update(meshes,feet,{dt:DT,working:!!life.pose,linger:.6,using:life.activity?.itemId,seated,seatId:resting?life.sitting.itemId:undefined,
        film:latch?{still,yaw:life.activity&&pose?pose.yaw??yaw:yaw,head:top,broad:guard.veil.broad}:undefined,
        lens:()=>[...guard(),...guard.veil(camera3.position,chest3,TAN,aspect,latch)]});
      const moved=eye.distanceTo(before3);before3.copy(eye);   // a shot still easing in is not held yet
      if(!still||cut||!heldAt||moved>=.5||eye.distanceTo(heldAt)>5){held=0;heldAt=eye.clone();}else held+=DT;
      for(const mesh of meshes){
        const clear=!!mesh.material.transparent&&mesh.material.opacity<.6;
        if(clear!==faded.has(mesh)){clear?faded.add(mesh):faded.delete(mesh);if(held>1)changes++;}
      }
    }
    const skip=new Set([life.sitting?.itemId,life.activity?.itemId]);
    frames.push({changes,face:life.activity&&pose?pose.yaw??yaw:yaw,dogs:dogsFor(pose),aspect,time,label,walking,moving:walking||!!route.length,at:{x:actor.x,y:actor.y},yaw,top,eye:eye.clone(),aim:aim.clone(),cut,fov:FOV,skip,posed:!!life.activity});
  };
  for(const id of activities){
    if(!life.ask(id))throw new Error('refused '+id);
    let held=0;
    for(let i=0;i<60*90&&held<stay;i++){frame(id);if(life.activity&&!route.length)held+=DT;}
  }
  sight.restore();
  return frames;
}

const hung=await dressing();
const view=new T.PerspectiveCamera(FOV,1,1,5000);
export function measure(frames){
  const cuts=[];let blocked=0,out=0,near=0,peakSpeed=0,peakAccel=0,reversals=0,calm=0,moves=0;
  const p=new T.Vector3(),dir=new T.Vector3();
  const by={},shots={};let veiled=0,posedFrames=0;
  const median=a=>a.length?[...a].sort((p,q)=>p-q)[a.length>>1]:null;
  let prev=null,furniture=0,prevRate=null,sign=[0,0],meal=0,heads=0;
  for(let i=0;i<frames.length;i++){
    const f=frames[i];
    dir.subVectors(f.aim,f.eye).normalize();
    const yaw=Math.atan2(dir.x,dir.z)*180/Math.PI,pitch=Math.asin(dir.y)*180/Math.PI;
    let hidden=false;
    view.aspect=f.aspect;view.updateProjectionMatrix();
    view.position.copy(f.eye);view.lookAt(f.aim);view.updateMatrixWorld();
    // At the meal: are both dogs' heads (a ball of 13 cm) whole in the picture?
    if(f.label==='feed'&&f.posed&&f.dogs.length){
      meal++;
      heads+=f.dogs.every(d=>[[13,0],[-13,0],[0,13],[0,-13]].every(([x,y])=>{
        p.set(d.x+Math.cos(d.heading)*22,36+y,d.y+Math.sin(d.heading)*22);
        p.addScaledVector(dir.clone().cross(view.up).normalize(),x).project(view);
        return Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&p.z<1;
      }));
    }
    let outsideNow=false;
    for(const h of [f.top-8,f.top*.72,f.top*.55]){
      p.set(f.at.x,h,f.at.y);
      const far=p.distanceTo(f.eye),d=dir.clone().subVectors(p,f.eye).normalize();
      if(boxes.some(b=>!f.skip.has(b.id)&&b.distanceToPoint(p)>25&&boxEntry(b,f.eye,d.x,d.y,d.z)<far-20))hidden=true;
      p.project(view);
      if(h!==f.top*.72&&(Math.abs(p.x)>.7||Math.abs(p.y)>.7||p.z>1))outsideNow=true;
    }
    furniture+=hidden;   // furniture stays solid more often than walls do
    if(between(f.eye.x,f.eye.y,f.eye.z,f.at.x,f.at.y))hidden=true;
    blocked+=hidden;out+=outsideNow;
    if(f.posed&&!f.walking){
      // Washing or the tree across his face or chest.
      posedFrames++;
      veiled+=[[f.top-12,8],[f.top*.65,0]].some(([h,out])=>{
        const q=new T.Vector3(f.at.x+Math.sin(f.face)*out,h,f.at.y-Math.cos(f.face)*out),far=q.distanceTo(f.eye),d=q.sub(f.eye).normalize();
        return hung.some(b=>boxEntry(b,f.eye,d.x,d.y,d.z)<far-3);
      });
      const s=shots[f.label]??={face:0,n:0,size:[],pitch:[],high:[],dogs:0,heads:0,under:0};
      const fx=Math.sin(f.face),fz=-Math.cos(f.face),dx=f.eye.x-f.at.x,dz=f.eye.z-f.at.y;
      s.n++;s.face+=(dx*fx+dz*fz)/Math.hypot(dx,dz)>Math.cos(80*Math.PI/180);
      const ndc=(x,y,z)=>p.set(x,y,z).project(view);
      const topY=ndc(f.at.x,f.top,f.at.y).y;s.size.push(50*(topY-ndc(f.at.x,0,f.at.y).y));
      s.pitch.push(Math.asin(-dir.y)*180/Math.PI);s.high.push(f.eye.y);
      s.under+=ndc(f.at.x+fx*8,f.top-12,f.at.y+fz*8).y<-.76||ndc(f.at.x+fx*32,f.label==='brush'?f.top-22:f.top<160?75:100,f.at.y+fz*32).y<-.76;
      // A dog's face is seen: the lens is in front of its shoulders and it is in the picture.
      for(const d of f.dogs){
        const hx=d.x+Math.cos(d.heading)*22,hz=d.y+Math.sin(d.heading)*22;
        ndc(hx,36,hz);
        s.dogs++;s.heads+=Math.abs(p.x)<1&&p.y<1&&p.y>-.76&&Math.cos(d.heading)*(f.eye.x-hx)+Math.sin(d.heading)*(f.eye.z-hz)>-.17*Math.hypot(f.eye.x-hx,f.eye.z-hz);
      }
    }
    const g=by[f.label+(f.posed?'':' walk')]??=[0,0,0,0];
    g[0]++;g[1]+=hidden;g[2]+=outsideNow;g[3]+=[...boxes,...solidWalls].some(b=>b.distanceToPoint(f.eye)<30)?1:0;
    if([...boxes,...solidWalls].some(b=>b.distanceToPoint(f.eye)<30))near++;
    if(prev){
      const dy=((yaw-prev.yaw+540)%360)-180,dp=pitch-prev.pitch;
      const jump=f.eye.distanceTo(prev.eye),turn=Math.hypot(dy,dp);
      if(jump>25||turn>4){cuts.push({time:f.time,label:f.label,jump:Math.round(jump),turn:Math.round(turn)});prevRate=null;sign=[0,0];}
      else{
        const rate=[dy/DT,dp/DT],speed=Math.hypot(...rate);
        peakSpeed=Math.max(peakSpeed,speed);
        if(prevRate)peakAccel=Math.max(peakAccel,Math.hypot(rate[0]-prevRate[0],rate[1]-prevRate[1])/DT);
        prevRate=rate;calm++;
        for(let k=0;k<2;k++){const s=Math.abs(rate[k])>1?Math.sign(rate[k]):0;if(s&&sign[k]&&s!==sign[k])reversals++;if(s)sign[k]=s;}
      }
    }
    prev={yaw,pitch,eye:f.eye};
  }
  const gaps=cuts.slice(1).map((c,i)=>c.time-cuts[i].time);
  const pct=n=>+(100*n/frames.length).toFixed(1);
  const all=Object.values(shots),sum=k=>all.reduce((n,s)=>n+s[k],0),flat=k=>all.flatMap(s=>s[k]);
  const tidy=(s,face,n,size,pitch,high,under,dogs,heads)=>({facePct:+(100*face/n).toFixed(0),sizePct:Math.round(median(size)),pitch:Math.round(median(pitch)),
    lensCm:Math.round(median(high)),underMenuPct:+(100*under/n).toFixed(0),dogFacePct:dogs?Math.round(100*heads/dogs):null});
  const held=tidy(null,sum('face'),sum('n'),flat('size'),flat('pitch'),flat('high'),sum('under'),sum('dogs'),sum('heads'));
  const each=Object.fromEntries(Object.entries(shots).map(([k,s])=>[k,tidy(null,s.face,s.n,s.size,s.pitch,s.high,s.under,s.dogs,s.heads)]));
  const flips=frames.reduce((o,f)=>{if(f.changes)o[f.label]=(o[f.label]||0)+f.changes;return o;},{});
  return {fadeChanges:frames.reduce((n,f)=>n+f.changes,0),flips,hungOverHimPct:+(100*veiled/posedFrames).toFixed(1),held,each,by,dogHeadsWholePct:meal?+(100*heads/meal).toFixed(1):null,seconds:+(frames.length*DT).toFixed(0),cuts:cuts.length,minGap:gaps.length?+Math.min(...gaps).toFixed(2):null,
    cutsUnder6s:gaps.filter(g=>g<6-.02).length,peakTurnDegS:Math.round(peakSpeed),peakAccelDegS2:Math.round(peakAccel),
    reversalsPerS:+(reversals/(calm*DT)).toFixed(2),blockedPct:pct(blocked),furnitureBlockedPct:pct(furniture),outsideMiddle70Pct:pct(out),nearWallPct:pct(near),list:cuts};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  // `--camera=<module>` films with another operator, for comparison.
  const camera=process.argv.find(a=>a.startsWith('--camera='))?.slice(9);
  for(const [name,aspect] of [['landscape',1376/1032],['portrait',952/1147]]){
    const {list,by,each,...summary}=measure(await run({before:process.argv.includes('--before'),camera,aspect,latch:!process.argv.includes('--unlatched')}));
    console.log(name,JSON.stringify(summary));
    for(const [k,v] of Object.entries(each))console.log(' ',k,JSON.stringify(v));
    if(process.argv.includes('--by'))console.log(Object.entries(by).map(([k,g])=>`${k}: ${(g[0]/60).toFixed(0)}s blocked ${(100*g[1]/g[0]).toFixed(0)}% outside ${(100*g[2]/g[0]).toFixed(0)}% nearWall ${(100*g[3]/g[0]).toFixed(0)}%`).join('\n'));
    if(process.argv.includes('--list'))console.log(list.map(c=>`${c.time.toFixed(1)}s ${c.label} ${c.jump}cm ${c.turn}deg`).join('\n'));
  }
}
