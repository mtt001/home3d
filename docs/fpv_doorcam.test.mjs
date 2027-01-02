import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {crossingDoor,clearFollowEye,followPose,wallFraction} from './fpv_orbit.js';
import {createGlide} from './camera_glide.js';
import {createAvoidance,createSightline,createLensGuard} from './camera_occlusion.js';

const threePath=process.env.HOME3D_THREE_MODULE;
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const entryRoute=[
  {x:830,z:600},{x:870,z:600},{x:910,z:600},{x:945,z:600},
  {x:970,z:600},{x:1005,z:600},{x:1030,z:610},{x:1045,z:635},
  {x:1045,z:670},{x:1045,z:705}
];
const sizes=[[1376,1032],[1032,1376]];
const walls=[...model.walls,...model.openings.filter(o=>['window','pier','tvwall'].includes(o.type))];
function inside(room,x,y){let v=false;for(let i=0,j=room.points.length-1;i<room.points.length;j=i++){const [xi,yi]=room.points[i],[xj,yj]=room.points[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)v=!v;}return v;}
const beside=(w,side)=>{const dx=w.x1-w.x0,dy=w.y1-w.y0,len=Math.hypot(dx,dy)||1,off=(w.t||12)/2+14;let n=0;for(let i=0;i<9;i++){const a=(i+.5)/9,x=w.x0+dx*a-dy/len*off*side,y=w.y0+dy*a+dx/len*off*side;if(model.rooms.some(r=>inside(r,x,y)))n++;}return n;};
const outerWalls=walls.filter(w=>w.type==='window'||beside(w,1)<7||beside(w,-1)<7);
const lerp=(a,b,t)=>a+(b-a)*t;
function trajectory(route,fps){
  const points=[];
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)*fps/93);
    const yaw=Math.atan2(b.x-a.x,-(b.z-a.z));
    for(let k=0;k<n;k++){const t=k/n;points.push({x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t),yaw});}
  }
  points.push({...route.at(-1),yaw:0});return points;
}
const bedroomRoute=[{x:284,z:228},{x:284,z:365},{x:284,z:425},{x:295,z:440},{x:350,z:440},{x:435,z:440}];
function metrics(T,width,height,route,fps){
  const dt=1/fps;
  let delta=0,peak=0,total=0,samples=0;
  const entry=route===entryRoute;
  const camera=new T.PerspectiveCamera(73,width/height,2,5000),glide=createGlide();
  const wallMeshes=walls.map(w=>{const dx=w.x1-w.x0,dz=w.y1-w.y0,len=Math.hypot(dx,dz),h=w.h||model.wallHeight||250,m=new T.Mesh(new T.BoxGeometry(len,h,w.t||12),new T.MeshBasicMaterial());m.position.set((w.x0+w.x1)/2,h/2,(w.y0+w.y1)/2);m.rotation.y=-Math.atan2(dz,dx);m.updateMatrixWorld();return m;});
  const sight=createSightline(T,camera),avoidance=createAvoidance(T,sight),feet=new T.Vector3();
  const face=new T.Vector3(),lastEye=new T.Vector3(),lastAim=new T.Vector3();
  let maxJump=0,maxAngle=0,maxFaceHudOverlap=0,leafEyeHits=0,wallEyeHits=0,faceOccludedFrames=0,leafOccludesFaceFrames=0,frames=0;const wallHits=[];
  let opaque=0,offscreenFaceFrames=0;
  const faceBounds={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  const ray=new T.Raycaster(),hitList=[];
  // Exact 4C leaf plane: hinge at the z1 end; its open leaf swings toward -x.
  const door=model.openings.find(o=>entry?o.style==='entry':o.name==='臥室1門'),length=Math.hypot(door.x1-door.x0,door.y1-door.y0)-4;
  const hinge=new T.Vector3(door.x1,102.5,door.y1), leaf=new T.Mesh(new T.BoxGeometry(length,door.top-5,4),new T.MeshBasicMaterial());
  // The authored 4C entry leaf opens 90 degrees from its closed north-south span.
  if(entry)leaf.position.set(hinge.x-length/2,102.5,hinge.z);
  else {leaf.rotation.y=Math.PI/2;leaf.position.set(hinge.x,102.5,hinge.z-length/2);}
  leaf.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(leaf);
  const meshes=[...wallMeshes,leaf],guard=createLensGuard(T,camera,()=>meshes);
  const lens=()=>[...guard(),...guard.veil(camera.position,face.copy(feet).setY(100),Math.tan(camera.fov*Math.PI/360),camera.aspect)];
  for(const p of trajectory(route,fps)){
    feet.set(p.x,0,p.z);
    const pose=offset=>followPose({point:{x:p.x,y:p.z},yaw:p.yaw,seated:false,orbit:{yaw:offset,pitch:0,scale:1},walls:outerWalls,smartCamera:true});
    const view=avoidance.choose(dt,pose,feet,meshes);
    const eye={x:p.x+view.dx,y:view.y,z:p.z+view.dz},aim={x:p.x+view.targetX,y:view.targetY,z:p.z+view.targetZ};
    const clip=(target,dx,dz)=>wallFraction(outerWalls,{x:target.x,y:target.z},dx,dz);
    glide.tick(dt,eye,aim,{clip});
    const position=new T.Vector3().copy(eye),target=new T.Vector3().copy(aim);
    const start=performance.now();
    if(frames)clearFollowEye(position,target,lastEye,lastAim,outerWalls,0,0,dt);
    const guardCost=performance.now()-start;
    Object.assign(eye,position);Object.assign(aim,target);
    if(frames){
      maxJump=Math.max(maxJump,Math.hypot(eye.x-lastEye.x,eye.y-lastEye.y,eye.z-lastEye.z));
      const va=new T.Vector3().subVectors(lastAim,lastEye).normalize(),vb=new T.Vector3().subVectors(aim,eye).normalize();
      maxAngle=Math.max(maxAngle,va.angleTo(vb)*180/Math.PI);
    }
    camera.position.set(eye.x,eye.y,eye.z);camera.lookAt(aim.x,aim.y,aim.z);camera.updateMatrixWorld(true);
    const fwdX=Math.sin(p.yaw),fwdZ=-Math.cos(p.yaw),sideX=Math.cos(p.yaw),sideZ=Math.sin(p.yaw);
    const corners=[];
    for(const [f,s,y] of [[10,-10,145],[10,10,145],[10,-10,185],[10,10,185]])
      corners.push(new T.Vector3(p.x+f*fwdX+s*sideX,y,p.z+f*fwdZ+s*sideZ).project(camera));
    const xs=corners.map(v=>(v.x+1)*width/2),ys=corners.map(v=>(1-v.y)*height/2);
    const rect={l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)};
    const hud=[{l:0,r:160,t:0,b:240},{l:width-160,r:width,t:0,b:240},{l:0,r:width,t:height-220,b:height}];
    const overlap=hud.reduce((n,h)=>n+Math.max(0,Math.min(rect.r,h.r)-Math.max(rect.l,h.l))*Math.max(0,Math.min(rect.b,h.b)-Math.max(rect.t,h.t)),0);
    maxFaceHudOverlap=Math.max(maxFaceHudOverlap,overlap);
    if(corners.some(c=>Math.abs(c.z)>1)||rect.l<0||rect.r>width||rect.t<0||rect.b>height)offscreenFaceFrames++;
    faceBounds.left=Math.min(faceBounds.left,rect.l);faceBounds.right=Math.max(faceBounds.right,rect.r);faceBounds.top=Math.min(faceBounds.top,rect.t);faceBounds.bottom=Math.max(faceBounds.bottom,rect.b);
    if(box.containsPoint(new T.Vector3(eye.x,eye.y,eye.z)))leafEyeHits++;
    const facePoint=new T.Vector3(p.x+fwdX*10,165,p.z+fwdZ*10),cameraPoint=new T.Vector3(eye.x,eye.y,eye.z),toFace=new T.Vector3().subVectors(facePoint,cameraPoint),faceDistance=toFace.length();
    ray.set(cameraPoint,toFace.normalize());ray.far=faceDistance-1;hitList.length=0;const old=meshes.map(m=>m.material.opacity),begin=performance.now();
    const crossing=crossingDoor(position,feet,model.openings.filter(o=>o.type==='door'));
    sight.update(meshes,feet,{targets:crossing?[facePoint]:[],refresh:crossing,lens,dt});
    if(crossing){
      const cost=guardCost+performance.now()-begin;
      samples++;total+=cost;peak=Math.max(peak,cost);
    }
    meshes.forEach((m,i)=>delta=Math.max(delta,Math.abs(old[i]-m.material.opacity)));
    ray.intersectObjects(meshes,false,hitList);
    if(hitList.some(hit=>hit.object.material.opacity>.5))opaque++;
    if(hitList.length){faceOccludedFrames++;if(hitList[0].object===leaf)leafOccludesFaceFrames++;}
    for(const w of walls){
      const d=pointSegmentDistance(eye.x,eye.z,w.x0,w.y0,w.x1,w.y1);
      if(d<(w.t||12)/2+3&&eye.y<(w.h||250)){if(outerWalls.includes(w)||wallMeshes[walls.indexOf(w)].material.opacity>.5)wallEyeHits++;wallHits.push({frame:frames,actor:[+p.x.toFixed(1),+p.z.toFixed(1)],eye:[+eye.x.toFixed(1),+eye.y.toFixed(1),+eye.z.toFixed(1)],wall:[w.x0,w.y0,w.x1,w.y1],distance:+d.toFixed(2)});}
    }
    lastEye.copy(eye);lastAim.copy(aim);
    frames++;
  }
  return{fps,delta,mean:total/samples,peak,samples,route:entry?'entry':'bedroom',resolution:`${width}x${height}`,frames,maxJumpCm:+maxJump.toFixed(3),maxAimAngleDeg:+maxAngle.toFixed(3),leafEyeHits,wallEyeHits,wallHits,opaque,faceOccludedFrames,leafOccludesFaceFrames,maxFaceHudOverlapPx2:+maxFaceHudOverlap.toFixed(2),offscreenFaceFrames,faceBoundsPx:Object.fromEntries(Object.entries(faceBounds).map(([k,v])=>[k,Number.isFinite(v)?+v.toFixed(1):null]))};
}
function pointSegmentDistance(x,z,x0,z0,x1,z1){const dx=x1-x0,dz=z1-z0,t=Math.max(0,Math.min(1,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-x0-dx*t,z-z0-dz*t);}

test('continuous 4C door and corner follow stays inside motion and portrait HUD limits', {skip:!threePath}, async t=>{
  const T=await import(pathToFileURL(threePath).href),results=[30,60,120].flatMap(fps=>[entryRoute,bedroomRoute].flatMap(route=>sizes.map(([w,h])=>metrics(T,w,h,route,fps))));
  const fpv=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  assert.match(fpv,/shownAim,outerWalls,cx,cy,dt/);
  assert.match(fpv,/refresh:crossing,dt:smartCamera\?dt:undefined/);
  assert.match(fpv,/OrbitGeometry\.clearFollowEye/,'production follow glide must reject wall-crossing camera motion');
  const out=process.env.DOORCAM_METRICS_OUT;if(out)writeFileSync(out,JSON.stringify(results,null,2)+'\n');
  for(const m of results){
    t.diagnostic(JSON.stringify({...m,wallHits:m.wallHits.length}));
    if(m.fps>=60){
      assert.ok(m.delta<=.25,'opacity changed abruptly');
      assert.ok(m.maxJumpCm<=(m.fps===120?8:15));
    }
    assert.ok(m.maxJumpCm<=25,`${m.resolution} boom moved ${m.maxJumpCm} cm/frame`);
    assert.ok(m.maxAimAngleDeg<=12,`${m.resolution} aim turned ${m.maxAimAngleDeg} degrees/frame`);
    assert.equal(m.opaque,0);
    assert.equal(m.leafEyeHits,0,`${m.resolution} lens entered the 4C leaf`);
    assert.equal(m.wallEyeHits,0,`${m.resolution} lens entered an exterior or opaque wall`);
    assert.equal(m.maxFaceHudOverlapPx2,0,`${m.resolution} face overlapped a HUD safe-area box`);
    assert.equal(m.offscreenFaceFrames,0,`${m.resolution} face left the viewport`);
  }
});

test('follow crosses TV partition and settles within two seconds', {skip:!threePath}, async t=>{
  const T=await import(pathToFileURL(threePath).href);
  for(const fps of [60,120]){
    const prev=new T.Vector3(640,202,300),look=new T.Vector3(640,90,200);
    let max=0,arrival=null;
    for(let f=0;f<=fps*2;f++){
      const x=Math.max(500,640-300*f/fps);
      const eye=new T.Vector3(x,202,300),aim=new T.Vector3(x-200,90,300);
      clearFollowEye(eye,aim,prev,look,outerWalls,0,0,1/fps);
      max=Math.max(max,eye.distanceTo(prev));
      if(eye.x===500)arrival??=f/fps;
      prev.copy(eye);look.copy(aim);
    }
    t.diagnostic(JSON.stringify({fps,max,arrival,x:prev.x}));
    assert.equal(prev.x,500);
    assert.ok(max<=(fps===120?8:15));
  }
});

test('omitting refresh keeps the original 100 ms cache and exponential fade', {skip:!threePath},async()=>{
  const T=await import(pathToFileURL(threePath).href);
  function replay(options){
    const camera=new T.PerspectiveCamera(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    const sight=createSightline(T,camera);
    return Array.from({length:9},(_,i)=>{
      sight.update([],null,{dt:1/60,lens:()=>i===0?[mesh]:[],...options});
      return mesh.material.opacity;
    });
  }
  const legacy=replay({});
  assert.deepEqual(legacy,replay({refresh:false}));
  for(let i=0;i<7;i++)assert.ok(Math.abs(legacy[i]-(.08+.92*Math.exp(-13*(i+1)/60)))<1e-10);
  assert.ok(legacy[7]>legacy[6]);
  assert.ok(replay({refresh:true})[1]>legacy[0]);
});

import {createChoiceView,createLeapGuard,PLACES} from './camera_choice.js';
import {createNav,TRASH_BIN} from './fpv_nav.js';
import {exerciseSpots,viewBarriers} from './fpv_workout.js';
import {isSeatFurniture,seatPose,standBeside} from './fpv_seats.js';

test('every fixed shot returns to auto without sticking on short partitions', {skip:!threePath},async t=>{
  const T=await import(pathToFileURL(threePath).href);
  const nav=createNav(model,()=>model.furniture),barriers=viewBarriers(model);
  const rooms=(x,z)=>model.rooms.some(r=>inside(r,x,z));
  const clip=(o,dx,dz)=>wallFraction(outerWalls,{x:o.x,y:o.z},dx,dz);
  const clear=(x,z,dx,dz)=>wallFraction(walls,{x,y:z},dx,dz);
  const V=(...xyz)=>new T.Vector3(...xyz);
  const orbit={yaw:0,pitch:0,scale:1},turns=[0,Math.PI/2,Math.PI,3*Math.PI/2];
  const free=[],counts={};
  // Sampled on the plan without the rubbish bin, or every later sample would move by one.
  TRASH_BIN.visible=false;
  const bare=createNav(model,()=>model.furniture);
  for(let x=0;x<950;x+=35)for(let y=0;y<690;y+=35)if(bare.free(x,y))free.push({x,y});
  delete TRASH_BIN.visible;
  const exhaustive=process.env.DOORCAM_ALL==='1';
  const fpv=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  assert.match(fpv,/if\(leavingFixedPose.*\)glide\.reset\(\)/);
  function check(kind,from,at,{x,y},yaw,key='auto'){
    counts[kind]=(counts[kind]||0)+1;
    const v=followPose({point:{x,y},yaw,seated:false,orbit,walls:outerWalls,smartCamera:true});
    const goal=V(x+v.dx,v.y,y+v.dz),target=V(x+v.targetX,v.targetY,y+v.targetZ);
    for(const fps of [30,60,120]){
      const dt=1/fps,prev=from.clone(),look=at.clone(),leap=createLeapGuard();
      const choice=createChoiceView({clear,inside:rooms,boxes:()=>[],cx:0,cy:0,storage:null});
      choice.glide(9,key,prev.clone(),look.clone(),prev,look);
      leap.key(key,prev,look,dt);
      // All four exits now start a fresh boom. The final shot blend stays live.
      const glide=createGlide(),eye=V(),aim=V();
      // From the far side of him the lens now goes round him (12/24), up to 2.5 s instead of through him.
      for(let frame=0;frame<2.5*fps;frame++){
        eye.copy(goal);aim.copy(target);
        glide.tick(dt,eye,aim,{clip});
        choice.glide(dt,leap.key('auto',eye,aim,dt),eye,aim,prev,look);
        clearFollowEye(eye,aim,prev,look,outerWalls,0,0,dt);
        assert.ok(eye.distanceTo(prev)<=Math.min(24.901,871*dt));
        prev.copy(eye);look.copy(aim);
      }
      assert.ok(prev.distanceTo(goal)<20,kind+' '+fps+'fps at '+[x,y,yaw]);
    }
  }
  check('living',V(618,130,83),V(706,91,270),{x:706,y:270},Math.PI);
  for(const item of model.furniture.filter(f=>isSeatFurniture(f)&&f.visible!==false&&!f.hidden)){
    for(const [dx,dy] of [[80,0],[-80,0],[0,80]]){
      const p=seatPose(item,0,0,{x:item.x+dx,y:item.y+dy});
      if(!p)continue;
      const s=standBeside(nav.free,p);
      if(!s)continue;
      const v=followPose({point:p,yaw:p.yaw,seated:true,safePoint:s,seatOffset:0,orbit,walls,smartCamera:true});
      for(const yaw of exhaustive?[s.yaw??p.yaw,...turns]:[s.yaw??p.yaw])
        check('seat',V(p.x+v.dx,v.y,p.y+v.dz),V(p.x+v.targetX,v.targetY,p.y+v.targetZ),s,yaw);
    }
  }
  const seen=new Set();
  free.forEach(({x,y},i)=>{
    if(i%6===0)for(const s of exerciseSpots(model,nav.free,model.furniture,x,y,0).slice(0,2)){
      const key=[s.x|0,s.y|0,s.yaw.toFixed(1)].join();
      if(seen.has(key))continue;
      seen.add(key);
      for(const angle of exhaustive?[1.6,-1.6,2.1,-2.1,2.7,-2.7]:[1.6]){
        const dx=Math.sin(s.yaw+angle)*208,dz=-Math.cos(s.yaw+angle)*208;
        const f=wallFraction(barriers,s,dx,dz);
        for(const turn of exhaustive?turns.slice(0,3):[0])
          check('exercise',V(s.x+dx*f,130,s.y+dz*f),V(s.x,91,s.y),s,s.yaw+turn);
      }
    }
    if(!exhaustive&&i%31)return;
    for(let k=0;k<3;k++){
      const dog=free[(i*17+k*53)%free.length];
      for(let j=0;j<8;j++){
        const a=((j+i)%8)*Math.PI/4+.3,dx=Math.sin(a)*165,dz=-Math.cos(a)*165;
        if(!rooms(dog.x+dx,dog.y+dz)||wallFraction(outerWalls,dog,dx,dz)<1)continue;
        check('dog',V(dog.x+dx,112,dog.y+dz),V(dog.x,26,dog.y),{x,y},turns[(i+k)%4],'dog');
        break;
      }
    }
    for(const [key,p] of Object.entries(PLACES)){
      const world=([x,y,z])=>V(x,z,y);
      for(const yaw of exhaustive?turns:[0])check('chosen',world(p.eye),world(p.aim),{x,y},yaw,key);
    }
  });
  for(const kind of ['seat','exercise','dog','chosen'])assert.ok(counts[kind]>0);
  t.diagnostic(JSON.stringify(counts));
});
