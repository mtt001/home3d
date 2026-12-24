import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {crossingDoor,clearFollowEye,followPose,wallFraction} from './fpv_orbit.js';
import {createGlide} from './camera_glide.js';
import {createAvoidance,createSightline} from './camera_occlusion.js';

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
function trajectory(route){
  const points=[];
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/3.1);
    const yaw=Math.atan2(b.x-a.x,-(b.z-a.z));
    for(let k=0;k<n;k++){const t=k/n;points.push({x:lerp(a.x,b.x,t),z:lerp(a.z,b.z,t),yaw});}
  }
  points.push({...route.at(-1),yaw:0});return points;
}
const bedroomRoute=[{x:284,z:228},{x:284,z:365},{x:284,z:425},{x:295,z:440},{x:350,z:440},{x:435,z:440}];
function metrics(T,width,height,route){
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
  const meshes=[...wallMeshes,leaf];
  for(const p of trajectory(route)){
    feet.set(p.x,0,p.z);
    const pose=offset=>followPose({point:{x:p.x,y:p.z},yaw:p.yaw,seated:false,orbit:{yaw:offset,pitch:0,scale:1},walls:outerWalls,smartCamera:true});
    const view=avoidance.choose(1/30,pose,feet,meshes);
    const eye={x:p.x+view.dx,y:view.y,z:p.z+view.dz},aim={x:p.x+view.targetX,y:view.targetY,z:p.z+view.targetZ};
    const clip=(target,dx,dz)=>wallFraction(outerWalls,{x:target.x,y:target.z},dx,dz);
    glide.tick(1/30,eye,aim,{clip});
    const position=new T.Vector3().copy(eye),target=new T.Vector3().copy(aim);
    if(frames)clearFollowEye(position,target,lastEye,lastAim,walls);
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
    ray.set(cameraPoint,toFace.normalize());ray.far=faceDistance-1;hitList.length=0;const instant=crossingDoor(position,feet,model.openings.filter(o=>o.type==='door'));
    sight.update(meshes,feet,{targets:instant?[facePoint]:[],dt:instant?undefined:1/30});
    ray.intersectObjects(meshes,false,hitList);
    if(hitList.some(hit=>hit.object.material.opacity>.5))opaque++;
    if(hitList.length){faceOccludedFrames++;if(hitList[0].object===leaf)leafOccludesFaceFrames++;}
    for(const w of walls){
      const d=pointSegmentDistance(eye.x,eye.z,w.x0,w.y0,w.x1,w.y1);
      if(d<(w.t||12)/2+3&&eye.y<(w.h||250)){wallEyeHits++;wallHits.push({frame:frames,actor:[+p.x.toFixed(1),+p.z.toFixed(1)],eye:[+eye.x.toFixed(1),+eye.y.toFixed(1),+eye.z.toFixed(1)],wall:[w.x0,w.y0,w.x1,w.y1],distance:+d.toFixed(2)});}
    }
    lastEye.copy(eye);lastAim.copy(aim);
    frames++;
  }
  return{route:entry?'entry':'bedroom',resolution:`${width}x${height}`,frames,maxJumpCm:+maxJump.toFixed(3),maxAimAngleDeg:+maxAngle.toFixed(3),leafEyeHits,wallEyeHits,wallHits,opaque,faceOccludedFrames,leafOccludesFaceFrames,maxFaceHudOverlapPx2:+maxFaceHudOverlap.toFixed(2),offscreenFaceFrames,faceBoundsPx:Object.fromEntries(Object.entries(faceBounds).map(([k,v])=>[k,Number.isFinite(v)?+v.toFixed(1):null]))};
}
function pointSegmentDistance(x,z,x0,z0,x1,z1){const dx=x1-x0,dz=z1-z0,t=Math.max(0,Math.min(1,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-x0-dx*t,z-z0-dz*t);}

test('continuous 4C door and corner follow stays inside motion and portrait HUD limits', {skip:!threePath}, async t=>{
  const T=await import(pathToFileURL(threePath).href),results=[entryRoute,bedroomRoute].flatMap(route=>sizes.map(([w,h])=>metrics(T,w,h,route)));
  const fpv=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  assert.match(fpv,/OrbitGeometry\.clearFollowEye/,'production follow glide must reject wall-crossing camera motion');
  const out=process.env.DOORCAM_METRICS_OUT;if(out)writeFileSync(out,JSON.stringify(results,null,2)+'\n');
  for(const m of results){
    t.diagnostic(JSON.stringify(m));
    assert.ok(m.maxJumpCm<=25,`${m.resolution} boom moved ${m.maxJumpCm} cm/frame`);
    assert.ok(m.maxAimAngleDeg<=12,`${m.resolution} aim turned ${m.maxAimAngleDeg} degrees/frame`);
    assert.equal(m.opaque,0);
    assert.equal(m.leafEyeHits,0,`${m.resolution} lens entered the 4C leaf`);
    assert.equal(m.wallEyeHits,0,`${m.resolution} lens entered a wall`);
    assert.equal(m.maxFaceHudOverlapPx2,0,`${m.resolution} face overlapped a HUD safe-area box`);
    assert.equal(m.offscreenFaceFrames,0,`${m.resolution} face left the viewport`);
  }
});
