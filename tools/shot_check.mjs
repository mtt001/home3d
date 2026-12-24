#!/usr/bin/env node
// Deterministic activity staging through the same station, exercise planner, activity
// director and dog brain used by the page. Furniture geometry comes from the 4C model.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
const threePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
if(!threePath){console.log(JSON.stringify({skipped:true,reason:'Set HOME3D_THREE_MODULE or THREE_MODULE to the local Three module'}));process.exit(0);}
const threeUrl=pathToFileURL(threePath).href;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(threeUrl)},shortCircuit:true};return n(s,c);}`));
const T=await import('three');
const {direct,station}=await import('../docs/owner_life.js');
const {createNav}=await import('../docs/fpv_nav.js');
const {followPose,wallFraction}=await import('../docs/fpv_orbit.js');
const {createSightline}=await import('../docs/camera_occlusion.js');
const bath=await import('../docs/dog_bath.js');
const {petShot}=await import('../docs/dog_play.js');
const company=await import('../docs/fpv_company.js');
const toy=await import('../docs/dog_toy_camera.js');
const {standPose,movePose,ROUTINE,FITNESS,WARMUP,STRETCH,MOBILITY,BADUANJIN,DYNAMIC,TAICHI,YOGA}=await import('../docs/avatar_exercise.js');
const {createFormView,viewBarriers,exerciseSpots}=await import('../docs/fpv_workout.js');
const {makeDogBrain}=await import('../docs/dog_brain.js');
const {targets:activityTargets}=await import('../docs/life_story.js');

const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const original=process.argv.includes('--legacy');
const furniture=structuredClone(M.furniture);
if(!original)(await import('../docs/kitchen_photo.js')).applyKitchenPhoto(furniture);
const nav=createNav(M,()=>furniture);
const athleteDogs=new Map(),startPoint=nav.spawn();
const spot=exerciseSpots(M,nav.free,furniture,startPoint.x,startPoint.y,startPoint.yaw||0)[0];
const walls=[...M.walls,...M.openings.filter(o=>['pier','tvwall','window'].includes(o.type))];
const [W,H]=(process.env.SHOT_CHECK_SIZE||process.argv.find(a=>/^\d+x\d+$/.test(a))||'1376x1032').split('x').map(Number),FOV=73;
const activities=[
  ['cook','cook','pan'],['feed','feed','bowl'],['throw-ball','throw-ball','ball'],['tug','tug','rope'],['pet','pet','hand'],['sofa','tv','remote'],
  ['bath','bath','towel'],['dry','dry','towel'],['read','read','book'],['coffee','coffee','cup'],['phone','phone','phone'],['balcony','balcony','watering-can'],
  ...['brush','wake','fridge','brew','bowls','pad','desk','water','stretch','eat','tv','sleep','wash','drink','music','towel','play'].map(id=>[id,id,id==='fridge'?'milk':id==='drink'?'glass':id==='water'||id==='balcony'?'watering-can':id==='brush'?'toothbrush':id==='wash'?'dish':id==='sleep'?'pillow':id==='pad'?'tablet':id==='desk'?'keyboard':id==='music'?'headphones':id==='towel'?'towel':id==='eat'?'plate':id==='wake'?'bed':'item']),
  ['taichi','taichi','', 'auto',TAICHI[0].id,TAICHI[0]]
];
const exerciseMoves=[...new Map([...ROUTINE,...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC,...TAICHI,...YOGA,{id:'jog',seconds:Infinity},{id:'easeMarch',reps:450,repTime:2/3}].map(move=>[move.id,move])).values()];
const exerciseModes=['auto','side','coach','front','follow'];
const rows=[...new Map(activities.map(r=>[r[0],r])).values(),...exerciseMoves.flatMap(move=>exerciseModes.map(mode=>[`exercise-${move.id}-${mode}`,'stretch',move.id,mode,move.id,move]))];
rows.push(['exercise-front','stretch','hands','front','jog'],['exercise-side','stretch','hands','side','jog'],['exercise-45','stretch','hands','coach','jog']);
// Use opaque furniture envelopes only. Dogs are live actors, shower glass isn't a solid box.
const boxes=furniture.filter(f=>f.w&&f.h&&f.d&&!f.hidden&&f.visible!==false&&!['dog','shower'].includes(f.category)).map(f=>{
  const mesh=new T.Mesh(new T.BoxGeometry(f.w,f.h,f.d),new T.MeshBasicMaterial());
  mesh.position.set(f.x,(f.elev||0)+f.h/2,f.y);mesh.rotation.y=-(f.angle||0);
  mesh.userData.id=f.id;mesh.updateMatrixWorld();return mesh;
});
const lensBoxes=boxes.map(mesh=>{const b=new T.Box3().setFromObject(mesh);return{min:b.min,max:b.max};});
function stage([label,id,prop,mode,moveId,moveSpec]){
  const start=startPoint;
  let a;
  if(label.startsWith('exercise')||id==='taichi'){if(spot)a={...spot,end:spot};}
  else if(id==='play'){a={end:{x:840,y:340},yaw:-Math.PI/2};}
  else if(id==='bath'||id==='dry')a={end:bath.SPOT,yaw:-Math.PI/2};
  else if(['throw-ball','tug','pet'].includes(id))a={end:{x:840,y:340},yaw:-Math.PI/2};
  else a=station(id,furniture,nav,start);
  if(!a)return{shot:label,station:id,missing:`page station()/exerciseSpots() returned no reachable scene from the page spawn`,points:[],score:0};
  const wash=id==='bath'||id==='dry',kneel=wash||id==='pet',playing=id==='throw-ball'||id==='tug';
  const p={x:a.seat?.x??a.end.x,y:a.seat?.y??a.end.y},yaw=a.yaw??0,pose={id,t:6,weight:1,yaw,seat:a.seat,replaying:false};
  const exercise=mode?movePose(standPose(),moveSpec||{id:moveId},moveSpec?.repTime?moveSpec.repTime*.37:6.12):null;
  const orbit={yaw:0,pitch:0,scale:1},clip=(p,x,z,b)=>wallFraction(walls,p,x,z,b);
  // D uses scripted companion approaches. Keep that exact case separate from
  // workouts, which use the real exercise keep-out and the move-specific cue.
  let liveDogs=athleteDogs.get(moveId);
  if(!liveDogs){
    const dogs=makeDogBrain(M,structuredClone(furniture));
    if(mode&&!original){
      dogs.setLivingRoom({life:true,dogLife:true,dogPair:true,hour:12,owner:{x:p.x,y:p.y,yaw},
        workout:()=>({active:true,x:p.x,y:p.y,yaw,move:moveId,space:{behind:35,ahead:185,half:50}}),busy:false});
      for(let i=0;i<360;i++)dogs.update(.1);
    }else{
      dogs.poses.slice(0,2).forEach((d,i)=>dogs.playMove(d.id,id==="balcony"?{x:i?140:80,y:i?620:580}:{x:p.x+(i?70:-70),y:p.y+45},130,{shot:label}));
      for(let s=0;s<36;s+=.05)dogs.update(.05);
    }
    liveDogs=wash?[{...bath.TUB,heading:0,elevation:bath.TRAY},{...bath.WATCH,heading:-Math.PI/2}]:dogs.poses.slice(0,2);
    if(id==='pet')liveDogs[0]={x:p.x-55,y:p.y,heading:0};
    if(mode)athleteDogs.set(moveId,liveDogs);
  }
  const normal=followPose({point:p,yaw,seated:!!a.seat,safePoint:a.end,seatOffset:a.seat?.seatOffset||0,orbit,walls,smartCamera:true});
  let view=normal;
  if(mode){
    const lens=createFormView(),barriers=viewBarriers(M);
    lens.setMode(mode);
    view=lens.frame(normal,{state:{active:true,move:moveId,pose:exercise},dt:.1,point:p,yaw,orbit,
      clip:(p,x,z,b)=>wallFraction(barriers,p,x,z,b),aspect:W/H,still:true,
      boxes:original?undefined:()=>lensBoxes,origin:{x:p.x,y:0,z:p.y},dogs:liveDogs.map(d=>({x:d.x,y:20+(d.elevation||0),z:d.y})),tan:Math.tan(FOV*Math.PI/360)});
  }else if(playing){
    view=toy.createView().frame(normal,{enabled:true,point:p,yaw,orbit,aspect:W/H,dt:1,clip,blocked:()=>false,still:true,
      ball:{x:p.x-(id==='tug'?35:90),y:p.y}});
  }else if(kneel){
    const {eye,aim}=wash?bath.VIEW:petShot(p,liveDogs[0],(q,x,z)=>clip({x:q.x,y:q.z},x,z));
    view={dx:eye.x-p.x,y:eye.y,dz:eye.z-p.y,targetX:aim.x-p.x,targetY:aim.y,targetZ:aim.z-p.y};
  }else view=company.frame(direct(normal,p,walls,pose),pose,p,clip);
  const camera=new T.PerspectiveCamera(FOV,W/H,2,5000);
  const dx=Math.sin(yaw),dz=-Math.cos(yaw),point=(f,h,r=0)=>new T.Vector3(p.x+dx*f-dz*r,h,p.y+dz*f+dx*r);
  const handY=kneel?37:a.seat?98:112;
  const points=[['face',exercise?point(exercise.pf+71*Math.sin(exercise.trunk),exercise.pu+71*Math.cos(exercise.trunk)):point(kneel?17:0,kneel?94:a.seat?139:166)],['left hand',point(kneel?38:25,handY,-16)],['right hand',id==='phone'?point(5,158,13):point(kneel?38:25,handY,16)]];
  const targets=!original&&activityTargets(id,6);
  if(targets)targets.forEach(([s,f,u],i)=>{points[i+1][1]=point(f,u,s);});
  if(exercise)exercise.hands.forEach((h,i)=>{points[i+1][1]=point(h.f,h.u,-h.s);});
  for(const [i,d] of liveDogs.entries())points.push(['dog '+(i+1)+' head',new T.Vector3(d.x+Math.cos(d.heading||0)*23,(d.elevation||0)+30,d.y+Math.sin(d.heading||0)*23)]);
  const item=furniture.find(f=>f.id===a.itemId);
  if(!mode)points.push([prop,id==='phone'?point(3,160,11):prop==='pan'&&item?new T.Vector3(item.x,item.h||90,item.y):prop==='bowl'&&item?new T.Vector3(item.x,12,item.y):targets?point(targets[1][1],targets[1][2],targets[1][0]):prop==='ball'?point(90,12):prop==='rope'?point(35,25):point(kneel?42:22,handY)]);
  camera.position.set(p.x+view.dx,view.y,p.y+view.dz);camera.lookAt(p.x+view.targetX,view.targetY,p.y+view.targetZ);camera.updateMatrixWorld(true);
  const sight=createSightline(T,camera),ray=new T.Raycaster();
  const dogs3=liveDogs.map(d=>new T.Vector3(d.x,20+(d.elevation||0),d.y));
  sight.update(boxes,point(0,0),{dogs:mode?undefined:dogs3.map((v,i)=>({...v,heading:liveDogs[i].heading})),
    working:!mode&&!kneel&&!playing,seated:!!a.seat,seatId:a.seat?a.itemId:null,
    targets:playing||id==='cook'?dogs3:mode?[point(0,90),point(0,154)]:[]});
  const result=points.map(([name,pt])=>{
    const q=pt.clone().project(camera),inside=q.z>=-1&&q.z<=1&&Math.abs(q.x)<=1&&Math.abs(q.y)<=1;
    ray.set(camera.position,pt.clone().sub(camera.position).normalize());ray.far=camera.position.distanceTo(pt)-1;
    const hits=ray.intersectObjects(boxes,false);
    const blocker=hiddenByWall(camera.position,pt,walls)||hits.find(h=>h.object.material.opacity>.5)?.object.userData.id;
    return {name,inside,blocker:blocker||null,fadeTarget:hits.some(h=>h.object.material.opacity<=.5),
      visible:inside&&!blocker,x:Math.round((q.x+1)*W/2),y:Math.round((1-q.y)*H/2)};
  });
  sight.restore();
  return{dogs:liveDogs.map(d=>[d.x,d.y]),shot:label,station:id,actor:{x:p.x,z:p.y,yaw},itemId:a.itemId||null,activeDogCount:liveDogs.length,camera:{eye:camera.position.toArray(),aim:camera.getWorldDirection(new T.Vector3()).multiplyScalar(100).add(camera.position).toArray(),fov:FOV},points:result,score:result.filter(x=>x.visible).length/result.length};
}
function hiddenByWall(eye,target,walls){
  const dir=new T.Vector3().subVectors(target,eye),len=dir.length();dir.normalize();
  // Match page solid target geometry: finite-height wall segments and rotated furniture
  // envelopes. A clipped/faded target is separately recorded as outside/occluded.
  for(const w of walls){const a=new T.Vector3(w.x0,0,w.y0),b=new T.Vector3(w.x1,0,w.y1),seg=new T.Vector3().subVectors(b,a),rel=new T.Vector3().subVectors(a,eye),den=dir.x*seg.z-dir.z*seg.x;if(Math.abs(den)<1e-8)continue;const ray=(rel.x*seg.z-rel.z*seg.x)/den,u=(rel.x*dir.z-rel.z*dir.x)/den;if(ray<=0||ray>=len||u<0||u>1)continue;const y=eye.y+dir.y*ray;if(y>0&&y<(w.h||250))return 'wall';}
  return false;
}
// Keep the established D floors; every added activity and exercise view has a 75% floor.

const legacyFloors={cook:5/6,feed:1,'throw-ball':5/6,tug:1,pet:1,sofa:1,'exercise-front':1,
  'exercise-side':4/5,'exercise-45':4/5,bath:1,dry:1,read:1,coffee:1,phone:1,balcony:1};
const shots=rows.filter(([id])=>original?id in legacyFloors:!['exercise-front','exercise-side','exercise-45'].includes(id)).map(stage);
const floorFor=shot=>original?legacyFloors[shot]:.75;
const missing=shots.filter(s=>s.missing).map(s=>({shot:s.shot,station:s.station,reason:s.missing}));
const summary={resolution:`${W}x${H}`,method:'page station()/dailyStation(), exerciseSpots(), followPose(), direct(), live dog brain, toy/pet/bath/form camera; deduped real routine moves through movePose; model walls and opaque furniture envelopes with createSightline; story activity hand targets, remaining body/prop landmarks are deterministic proxies',fov:FOV,coverage:{activityShots:new Set([...activities.map(x=>x[0]),'taichi']).size,exerciseMoveViews:exerciseMoves.length*exerciseModes.length,exerciseMoves:exerciseMoves.map(x=>x.id),exerciseModes,legacyShots:original?15:0,checked:shots.length,missing:missing.map(x=>x.shot)},shots:shots.map(s=>({shot:s.shot,score:s.score,floor:floorFor(s.shot),missing:s.missing||null,visible:s.points.filter(p=>p.visible).map(p=>p.name)})),overall:shots.reduce((n,s)=>n+s.points.filter(p=>p.visible).length,0)/shots.reduce((n,s)=>n+s.points.length,0),missing};
const out=process.env.SHOT_CHECK_OUT;if(out){mkdirSync(dirname(out),{recursive:true});writeFileSync(out,JSON.stringify({summary,shots},null,2)+'\n');}
console.log(JSON.stringify({summary,shots},null,2));if(process.argv.includes('--assert'))for(const s of shots)assert.ok(s.score>=floorFor(s.shot),`${s.shot}: ${(s.score*100).toFixed(1)}% below ${(100*floorFor(s.shot)).toFixed(1)}%`);
