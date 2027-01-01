// The live 60 Hz avatar, including the fitted hand mesh. No remote assets.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {load} from './motion_fixture.mjs';
import {station,createLife,storyAt} from '../docs/owner_life.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
import {createNav} from '../docs/fpv_nav.js';
import {facewashBeat} from '../docs/life_facewash.js';

export async function probe({quick=false}={}){
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture);
const routes=['tv','desk','bed','cook'].map(id=>{
  // TV and sleep use the same sofa bed. Start beside the separate mattress too.
  const bed=model.furniture.find(i=>i.id==='和室-4');
  const from=id==='bed'?{end:nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y})}:station(id,model.furniture,nav,nav.spawn());
  if(!from)throw Error('No start station '+id);
  const pose=station('facewash',model.furniture,nav,from.end);
  if(!pose)throw Error('No basin route from '+id+' '+JSON.stringify(from.end));
  return {start:id,from:from.end,waypoints:pose.path.length,endpoint:pose.end};
});
const place=station('facewash',model.furniture,nav,nav.spawn());
if(!place)throw Error('No basin station');
const {THREE:T,avatar,bone}=await load();
const nativeFetch=globalThis.fetch;
globalThis.fetch=async request=>{
  const url=typeof request==='string'?request:request.url;
  if(!url.startsWith('file:'))throw Error('Network disabled');
  return new Response(readFileSync(fileURLToPath(url)));
};
let mounted;
try{
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {mountHands}=await import('../docs/owner_hands.js');
  const loader=new GLTFLoader().register(()=>({name:'no-textures',loadTexture:()=>Promise.resolve(new T.Texture())}));
  const bytes=readFileSync(new URL('../docs/assets/owner-hand.glb',import.meta.url));
  mounted=mountHands(T,avatar.root,await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
  if(!mounted)
    throw Error('Sculpted hands unavailable');
}finally{globalThis.fetch=nativeFetch;}
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
const head=bone('head'), hand=avatar.root.getObjectByName('owner-hands');
const body=avatar.root.getObjectByName('outfit-baked');
const pose={...place,id:'facewash',choreography:true,weight:1,t:0};
function update(t,weight=1,stow=null){
  const life=t==null?null:{...pose,t,weight,...(stow==null?{}:{stow})};
  avatar.update({visible:true,dt:1/60,x:place.end.x,z:place.end.y,yaw:place.yaw,automatic:true,life});
  mounted.update(life,1/60,false);
  avatar.root.parent.updateMatrixWorld(true);
}
for(let i=0;i<60;i++)update(0,0);
update(0,0);
await import('../docs/life_facewash.js');
await new Promise(r=>setImmediate(r));
// The fixture's fitted face triangles are stored in head space. Use centimetres
// for distance queries, independent of the avatar's bone scale.
const scale=head.getWorldScale(V()).x;
const inv=head.matrixWorld.clone().invert();
const toHead=p=>p.applyMatrix4(inv).multiplyScalar(scale);
const index=body.geometry.index;
const surfaces={};
for(const [name,pattern] of Object.entries({face:/^outfit-oval-face$/,nose:/^outfit-nose$/,eye:/^outfit-eye-white$/})){
  const triangles=[];
  for(const part of body.userData.parts.filter(p=>pattern.test(p.name))){
    for(let j=part.indexStart;j<part.indexStart+part.indexCount;j+=3){
      const points=[0,1,2].map(k=>toHead(body.getVertexPosition(index.getX(j+k),V()).applyMatrix4(body.matrixWorld)));
      const tri=new T.Triangle(...points), normal=tri.getNormal(V());
      if(normal.z<0)normal.negate();
      if(normal.lengthSq()>.5)triangles.push({tri,normal});
    }
  }
  surfaces[name]=triangles;
}
if(!surfaces.face.length)throw Error('No face triangles');
const grid={};
const cell=2;
for(const [name,triangles] of Object.entries(surfaces)){
  const map=new Map();grid[name]=map;
  for(const entry of triangles){
    const {a,b,c}=entry.tri;
    const x0=Math.floor(Math.min(a.x,b.x,c.x)/cell),x1=Math.floor(Math.max(a.x,b.x,c.x)/cell);
    const y0=Math.floor(Math.min(a.y,b.y,c.y)/cell),y1=Math.floor(Math.max(a.y,b.y,c.y)/cell);
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
      const key=x+','+y;
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(entry);
    }
  }
}
const closest=V(), delta=V(), rayHit=V(), frontRay=new T.Ray(V(),V(0,0,-1));
function distance(p,name){
  const map=grid[name],x=Math.floor(p.x/cell),y=Math.floor(p.y/cell);
  let best=Infinity,sign=1;
  for(let i=x-2;i<=x+2;i++)for(let j=y-2;j<=y+2;j++)
    for(const {tri,normal} of map.get(i+','+j)||[]){
      tri.closestPointToPoint(p,closest);
      const d=delta.copy(p).sub(closest),len=d.lengthSq();
      if(len<best){best=len;sign=d.dot(normal)<0?-1:1;}
    }
  // A nearest point on the edge of the oval can lie behind its tangent
  // plane even when the query is beside the head. Require projected
  // surface coverage before calling it penetration.
  if(sign<0&&Number.isFinite(best)){
    frontRay.origin.set(p.x,p.y,100);
    const covered=(map.get(x+','+y)||[]).some(({tri})=>frontRay.intersectTriangle(tri.a,tri.b,tri.c,false,rayHit)!==null);
    if(!covered)sign=1;
  }
  return Math.sqrt(best)*sign;
}
const attrs=hand.geometry.attributes,sk=hand.skeleton;
const vertices=[[],[]];
for(let i=0;i<attrs.position.count;i++){
  let k=0;for(let n=1;n<4;n++)if(attrs.skinWeight.getComponent(i,n)>attrs.skinWeight.getComponent(i,k))k=n;
  const name=sk.bones[attrs.skinIndex.getComponent(i,k)].name.toLowerCase();
  const side=/(?:-l-|palml|middlehandl|thumb-l-)/.test(name)?0:1;
  const palm=/^(palm|middlehand)/.test(name);
  vertices[side].push({i,palm,name});
}
const ranges={},counts={},maxima={};
function range(k,n){if(!Number.isFinite(n))return;const a=ranges[k]??=[Infinity,-Infinity];a[0]=Math.min(a[0],n);a[1]=Math.max(a[1],n);}
const worst={},jumps=[],hits=[],clearanceAt={};let faceWorst=null;let now=0,prevBone=null,prevElbows=null;
function max(k,n){if(Number.isFinite(n)&&n>(maxima[k]??0)){maxima[k]=n;worst[k]=+now.toFixed(3);}}
function count(k){counts[k]=(counts[k]??0)+1;}
const palmPoint=(side)=>bone('palm'+side).getWorldPosition(V())
  .add(V(0,5,-2.2).applyQuaternion(bone('palm'+side).getWorldQuaternion(Q())));
const wrist=(side)=>{
  const d=bone('palm'+side).getWorldPosition(V()).sub(bone('lowerarm'+side).getWorldPosition(V()))
    .normalize().applyQuaternion(bone('palm'+side).getWorldQuaternion(Q()).invert());
  return [Math.atan2(d.z,d.y)*180/Math.PI,Math.atan2(d.x,d.y)*180/Math.PI];
};
const feet=['footl','footr'].map(name=>{
  const foot=bone(name);
  return {foot,start:foot.getWorldPosition(V()),flat:foot.getWorldQuaternion(Q())};
});
let prev=null,prevCloth=null;
const dryY=[[],[]];
const localBasin=p=>{
  const a=place.anchor.angle||0,x=p.x-place.anchor.x,z=p.z-place.anchor.y;
  return V(x*Math.cos(a)+z*Math.sin(a),p.y,-x*Math.sin(a)+z*Math.cos(a));
};
function solid(p){
  const {x,y,z}=localBasin(p);
  // The same slab, stem, spout and mirror dimensions as the drawn basin.
  if(Math.abs(x)<52*.33&&Math.abs(z)<42*.29&&y>83&&y<85)return 'slab';
  if(Math.abs(x)<1.4&&Math.abs(z-42*.32)<1.4&&y>84&&y<98)return 'tap';
  if(Math.abs(x)<1.1&&Math.abs(z-42*.22)<6&&y>96&&y<98)return 'tap';
  if(Math.abs(x)<1.3&&Math.abs(z-42*.08)<4&&y>94.7&&y<97.3)return 'tap';
  if(Math.abs(x)<31&&Math.abs(z-20)<1.1&&y>100&&y<163)return 'mirror';
  const radius=Math.hypot(x/1,(z)*52/42);
  const shell= y>=66&&y<=85 ? (y<67?2:y<73?10.4+(y-67)*.95:y<82?17.6+(y-73)*.52:22.36+(y-82)*.34): -1;
  if(shell>0&&Math.abs(radius-shell)<.6)return 'bowl';
  return null;
}
// Intersect a ray with the actual skinned shirt triangles. The projection is
// in the basin frame, so front/back crossings remain comparable in centimetres.
const shirt=body.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
const sleeves=body.userData.parts.filter(p=>p.name.startsWith('outfit-continuous-sleeve-'));
function depthGrid(mesh,part){
  const index=mesh.geometry.index;
  if(!part)throw Error('No contact surface');
  const map=new Map(),cache=new Map(),cell=4;
  const point=i=>{
    if(!cache.has(i))cache.set(i,localBasin(mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld)));
    return cache.get(i);
  };
  for(let j=part.indexStart;j<part.indexStart+part.indexCount;j+=3){
    const a=point(index.getX(j)),b=point(index.getX(j+1)),c=point(index.getX(j+2));
    const det=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
    if(Math.abs(det)<1e-8)continue;
    const tri={a,b,c,det};
    for(let x=Math.floor(Math.min(a.x,b.x,c.x)/cell);x<=Math.floor(Math.max(a.x,b.x,c.x)/cell);x++)
      for(let y=Math.floor(Math.min(a.y,b.y,c.y)/cell);y<=Math.floor(Math.max(a.y,b.y,c.y)/cell);y++){
        const k=x+','+y;if(!map.has(k))map.set(k,[]);map.get(k).push(tri);
      }
  }
  return p=>{
    const zs=[];
    for(const {a,b,c,det} of map.get(Math.floor(p.x/cell)+','+Math.floor(p.y/cell))||[]){
      const u=((b.y-c.y)*(p.x-c.x)+(c.x-b.x)*(p.y-c.y))/det;
      const v=((c.y-a.y)*(p.x-c.x)+(a.x-c.x)*(p.y-c.y))/det;
      if(u>=0&&v>=0&&u+v<=1)zs.push(u*a.z+v*b.z+(1-u-v)*c.z);
    }
    zs.sort((a,b)=>a-b);
    const unique=zs.filter((z,i)=>!i||z-zs[i-1]>1e-4);
    let depth=0;
    for(let i=0;i+1<unique.length;i+=2)
      if(p.z>unique[i]&&p.z<unique[i+1])depth=Math.max(depth,Math.min(p.z-unique[i],unique[i+1]-p.z));
    return depth;
  };
}
function armClearance(){
  const depth=depthGrid(body,shirt),ih=head.matrixWorld.clone().invert();
  const shoulders=['upperarml','upperarmr'].map(s=>bone(s).getWorldPosition(V()));
  const check=(p,kind)=>{
    const d=depth(localBasin(p));
    if(d>.5){count(kind+'ShirtHits');if(d>(maxima[kind+'ShirtDepthCm']??0))clearanceAt[kind+'Shirt']={t:now,p:localBasin(p).toArray().map(n=>+n.toFixed(1)),d:+d.toFixed(2)};max(kind+'ShirtDepthCm',d);}
    if(d>.5)count(kind+'Shirt_s'+Math.floor(now));
    const h=p.clone().applyMatrix4(ih).multiplyScalar(scale),hd=distance(h,'face');
    if(h.z>3&&hd<-.5&&Number.isFinite(hd)){count(kind+'HeadHits');if(-hd>(maxima[kind+'HeadDepthCm']??0))clearanceAt[kind+'Head']={t:now,h:h.toArray().map(n=>+n.toFixed(1)),d:+(-hd).toFixed(2)};max(kind+'HeadDepthCm',-hd);count(kind+'Head_s'+Math.floor(now));}
  };
  for(const side of vertices)for(const {i} of side)check(hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld),'hand');
  for(const part of sleeves)for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i+=12){
    const p=body.getVertexPosition(i,V()).applyMatrix4(body.matrixWorld);
    // The sleeve seam deliberately joins the shirt at the shoulder.
    if(Math.min(...shoulders.map(s=>s.distanceTo(p)))>18)check(p,'sleeve');
  }
}
const garment=sleeves.flatMap(part=>Array.from({length:part.vertexCount},(_,j)=>part.vertexStart+j));
const clothPoints=garment.map(()=>V()),point=V();
function armSteps(t,mode){
  now=t;
  const elbows=['l','r'].map(side=>{
    const elbow=bone('lowerarm'+side).getWorldPosition(V());
    max('elbowAboveShoulderCm',elbow.y-bone('upperarm'+side).getWorldPosition(V()).y);
    return elbow;
  });
  if(prevElbows)for(let i=0;i<2;i++)max(mode+'ElbowStepCm',elbows[i].distanceTo(prevElbows[i]));
  let d=0;
  for(let i=0;i<garment.length;i++){
    body.getVertexPosition(garment[i],point).applyMatrix4(body.matrixWorld);
    if(prevElbows)d=Math.max(d,clothPoints[i].distanceToSquared(point));
    clothPoints[i].copy(point);
  }
  max(mode+'SleeveStepCm',Math.sqrt(d));
  prevElbows=elbows;
}
function sample(t,mode='main',stow=null){
  now=t+(stow??0);
  const beat=facewashBeat(t,stow);
  if(mode==='stop')armSteps(now,mode);
  const palms=['l','r'].map(palmPoint);
  const bs=['l','r'].map(s=>({p:bone('palm'+s).getWorldPosition(V()),q:bone('palm'+s).getWorldQuaternion(Q())}));
  if(prev)for(let i=0;i<2;i++){const d=palms[i].distanceTo(prev[i]);max(mode+'HandStepCm',d);if(d>8&&jumps.length<35)jumps.push({mode,t,stow,i,d:+d.toFixed(2),from:prev[i].toArray().map(Math.round),to:palms[i].toArray().map(Math.round),wrist:bs[i].p.distanceTo(prevBone[i].p),turn:bs[i].q.angleTo(prevBone[i].q)*180/Math.PI});}
  prev=palms.map(p=>p.clone());prevBone=bs;
  for(const side of ['l','r']){
    const w=wrist(side);max(mode+'FlexAbsDeg',Math.abs(w[0]));max(mode+'SideAbsDeg',Math.abs(w[1]));
  }
  const towel=avatar.root.parent.getObjectByName('facewash-towel');
  if(towel){
    const p=towel.getWorldPosition(V());
    if(prevCloth)max(mode+'ClothStepCm',p.distanceTo(prevCloth));
    prevCloth=p;
    // Check every carried frame, including the reverse trip after a cancel.
    // A nearest vertex gives an upper bound on distance to the fabric.
    if(beat.towel>0&&t<22&&towel.position.y>97.001){
      const axis=palms[0].clone().sub(palms[1]);
      range(mode+'ClothBetween',p.clone().sub(palms[1]).dot(axis)/axis.lengthSq());
      const local=towel.matrixWorld.clone().invert();
      const layers=towel.children.filter(o=>['facewash-fabric','facewash-fold'].includes(o.name));
      for(const [side,point] of palms.entries()){
        const center=point.clone().applyMatrix4(local),v=V();
        let best=Infinity;
        for(const mesh of layers){
          const a=mesh.geometry.attributes.position;
          for(let j=0;j<a.count;j++)best=Math.min(best,v.fromBufferAttribute(a,j).distanceToSquared(center));
        }
        max(mode+'GripCenter'+side+'Cm',Math.sqrt(best));
      }
    }
  }
  if(mode!=='main')return;
  const rootQ=avatar.root.getWorldQuaternion(Q()).invert();
  const mid=bone('upperarml').getWorldPosition(V()).lerp(bone('upperarmr').getWorldPosition(V()),.5);
  for(const side of ['l','r']){
    const elbow=bone('lowerarm'+side).getWorldPosition(V());
    const shoulder=bone('upperarm'+side).getWorldPosition(V());
    if((t>=12.3&&t<=14.7)||(t>=14.7&&t<=17)||(t>=20.7&&t<=23.3)){
      const forward=localBasin(elbow).z-localBasin(palmPoint(side)).z;
      range(t<=14.7?'returnElbowForwardCm':t<=17?'pickupElbowForwardCm':'hangElbowForwardCm',forward);
    }
    const d=elbow.clone().sub(shoulder).applyQuaternion(rootQ);
    max('elbowAboveShoulderCm',d.y);
    const lateral=elbow.clone().sub(mid).applyQuaternion(rootQ).x*(side==='l'?-1:1);
    if(lateral<0)max('elbowAcrossBodyCm',-lateral);
    if(t>=12.7&&t<=14.7){
      range('tapElbowHeightCm',d.y);
      range('tapElbowLateralCm',lateral);
      max('tapElbowAboveShoulderCm',d.y);
      if(lateral<0)max('tapElbowAcrossBodyCm',-lateral);
      if(side==='l')max('freeHandHipDistanceCm',palms[0].distanceTo(bone('upperlegl').getWorldPosition(V())));
    }
    if((t<2.2||t>12.7&&t<14.7)&&side==='r')max('tapFlexDeg',Math.abs(wrist(side)[0]));
  }
  count('frames');
  const active=beat.lift>.98, dry=beat.towel>.98&&beat.pat>.98;
  if(active||dry){
    const ih=head.matrixWorld.clone().invert();
    for(let s=0;s<2;s++){
      let palmGap=Infinity,inside=0,nose=Infinity,eye=Infinity,noseInside=0,eyeInside=0;
      for(const {i,palm} of vertices[s]){
        const p=hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld);
        const h=p.clone().applyMatrix4(ih).multiplyScalar(scale);
        const d=distance(h,'face');
        if(palm&&d>=-.5)palmGap=Math.min(palmGap,d);
        if(d<0&&Number.isFinite(d)){inside=Math.max(inside,-d);if(!faceWorst||-d>faceWorst.depth)faceWorst={t,side:s,vertex:i,palm,name:sk.bones[attrs.skinIndex.getComponent(i,0)].name,point:h.toArray(),depth:-d};}
        const n=distance(h,'nose'),e=distance(h,'eye');
        nose=Math.min(nose,Math.abs(n));eye=Math.min(eye,Math.abs(e));
        if(n<0&&n> -3)noseInside=Math.max(noseInside,-n);
        if(e<0&&e> -3)eyeInside=Math.max(eyeInside,-e);
      }
      const label=active?'wash':'dry';
      if(Number.isFinite(palmGap)){range(label+'PalmGapCm',palmGap);count(label+'PalmContactFrames');}
      else count(label+'MissingPalmFrames');
      max(label+'FaceInsideCm',inside);max(label+'NoseInsideCm',noseInside);max(label+'EyeInsideCm',eyeInside);
      range(label+'NoseNearestCm',nose);range(label+'EyeNearestCm',eye);
    }
  }
  if(beat.cup>.98&&beat.lift<.02){
    for(let side=0;side<2;side++){
      const p=palms[side];let stream=Infinity;
      for(const {i} of vertices[side]){const v=localBasin(hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld));if(v.y>=85.3&&v.y<=95.3)stream=Math.min(stream,Math.hypot(v.x,v.z+1.3));}
      range('cupHandStreamNearestCm',stream);
      const b=localBasin(p);
      range('cupStreamHorizontalCm',Math.hypot(b.x,b.z+1.3));
      range('cupHeightCm',b.y);
    }
  }
  if((t>=.8&&t<=1.35)||(t>=13.45&&t<=13.9)){
    const object=avatar.root.parent.getObjectByName('facewash-handle');
    const local=object.matrixWorld.clone().invert(),box=object.geometry.parameters;
    let nearest=Infinity;
    for(const {i} of vertices[1]){
      const v=hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld).applyMatrix4(local);
      nearest=Math.min(nearest,Math.hypot(Math.max(0,Math.abs(v.x)-box.width/2),
        Math.max(0,Math.abs(v.y)-box.height/2),Math.max(0,Math.abs(v.z)-box.depth/2)));
    }
    range(t<2?'tapOnCm':'tapOffCm',nearest);
  }
  // Measure both layers at 60 Hz, including the first and last rail contact.
  if(t>=15.7&&t<=22){
    const depth=depthGrid(hand,{indexStart:0,indexCount:hand.geometry.index.count});
    for(const name of ['facewash-fabric','facewash-fold']){
      const mesh=towel.getObjectByName(name),attr=mesh.geometry.attributes.position;
      for(let j=0;j<attr.count;j++){
        const p=V().fromBufferAttribute(attr,j).applyMatrix4(mesh.matrixWorld);
        max('fabricHandDepthCm',depth(localBasin(p)));
      }
    }
  }
  if(beat.towel>.05&&Math.round(t*60)%6===0){
    const cloth=avatar.root.parent.getObjectByName('facewash-fabric');
    const attr=cloth.geometry.attributes.position,points=[];
    for(let j=0;j<attr.count;j++)points.push(V().fromBufferAttribute(attr,j).applyMatrix4(cloth.matrixWorld));
    const outer=cloth.parent.getObjectByName('facewash-fold');
    const both=points.slice(),back=outer.geometry.attributes.position;
    for(let j=0;j<back.count;j++)both.push(V().fromBufferAttribute(back,j).applyMatrix4(outer.matrixWorld));
    for(let side=0;side<2;side++){
      let nearest=Infinity;
      for(let j=0;j<vertices[side].length;j+=4){
        const {i,palm}=vertices[side][j];if(!palm)continue;
        const p=hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld);
        for(const c of both){
          const d=p.distanceToSquared(c);
          if(d<nearest*nearest)nearest=Math.sqrt(d);
        }
      }
      range('towelGrip'+side+'Cm',nearest);
      if(!Number.isFinite(nearest))count('missingGrip');
      if(side===1)range('towelGripCm',nearest);
      if(beat.towel>.98&&beat.pat>.98){
        // Find the cloth directly beneath the centre of the drawn palm,
        // using the skinned palm surface and the deformed cloth triangles.
        const center=V();let n=0;
        for(const {i,palm} of vertices[side])if(palm){
          center.add(hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld));n++;
        }
        center.multiplyScalar(1/n);
        const ix=cloth.geometry.index,tri=new T.Triangle(),near=V(),under=V();
        let best=Infinity;
        for(let j=0;j<ix.count;j+=3){
          tri.a.copy(points[ix.getX(j)]);tri.b.copy(points[ix.getX(j+1)]);tri.c.copy(points[ix.getX(j+2)]);
          tri.closestPointToPoint(center,near);
          const d=near.distanceToSquared(center);
          if(d<best){best=d;under.copy(near);}
        }
        const h=under.applyMatrix4(head.matrixWorld.clone().invert()).multiplyScalar(scale);
        const d=distance(h,'face');
        range('underPalm'+side+'Cm',d);
        max('underPalm'+side+'InsideCm',-d);
      }
    }
  }
  if(beat.towel>.98){
    const cloth=avatar.root.parent.getObjectByName('facewash-fabric');
    if(!cloth?.parent.visible)count('missingTowelFrames');
    else if(dry){
      // Actual cloth vertices against the head surface.
      const attr=cloth.geometry.attributes.position;
      let gap=Infinity,inside=0;
      for(let i=0;i<attr.count;i++){
        const p=V().fromBufferAttribute(attr,i).applyMatrix4(cloth.matrixWorld);
        p.applyMatrix4(head.matrixWorld.clone().invert()).multiplyScalar(scale);
        const d=distance(p,'face');
        if(d>=-.5)gap=Math.min(gap,d);
        if(d<0&&Number.isFinite(d))inside=Math.max(inside,-d);
        if(Math.round(t*60)%6===0){
          for(const part of ['nose','eye']){
            const depth=distance(p,part);
            if(depth<0)max('towel'+part+'InsideCm',-depth);
          }
        }
      }
      range('towelGapCm',gap);max('towelInsideCm',inside);
      if(Math.round(t*60)%6===0){
        const ih=head.matrixWorld.clone().invert();
        const points=[];
        for(let i=0;i<attr.count;i++)points.push(V().fromBufferAttribute(attr,i).applyMatrix4(cloth.matrixWorld).applyMatrix4(ih).multiplyScalar(scale));
        // Compare the drawn fabric with the fitted face triangles in each band.
        const bands={forehead:[3,8],eyes:[0,3],nose:[-3,0],mouth:[-6,-3],chin:[-10,-6]};
        for(const [name,[lo,hi]] of Object.entries(bands)){
          let nearest=Infinity;
          for(const {tri} of surfaces.face){
            const c=tri.getMidpoint(V());
            if(Math.abs(c.x)>2||c.y<lo||c.y>hi)continue;
            for(const p of points)nearest=Math.min(nearest,p.distanceTo(c));
          }
          range('cloth'+name+'Cm',nearest);
        }
        for(let side=0;side<2;side++)dryY[side].push(palms[side].clone().applyMatrix4(ih).y*scale);
      }
    }
  }
  for(const {foot,start,flat} of feet){
    max('plantedAnkleDriftCm',foot.getWorldPosition(V()).distanceTo(start));
    max('footAngleFromStandingDeg',foot.getWorldQuaternion(Q()).angleTo(flat)*180/Math.PI);
  }
  // Check actual hand and clothing vertices against fixture solids at 10 Hz.
  if(Math.round(t*60)%6===0){
    armClearance();
    for(const side of vertices)for(const {i} of side){
      const p=hand.getVertexPosition(i,V()).applyMatrix4(hand.matrixWorld);
      const hit=solid(p);if(hit){count('handSolid_'+hit);count('handSolid_'+hit+'_s'+Math.floor(t));if(hits.length<25)hits.push({hit,t,p:localBasin(p).toArray().map(n=>+n.toFixed(1))});}
    }
    const drawn=new Set(body.geometry.index.array);
    let n=0;
    for(const i of drawn){
      if(n++%40)continue;
      const p=body.getVertexPosition(i,V()).applyMatrix4(body.matrixWorld),hit=solid(p);
      if(hit){count('bodySolid_'+hit);count('bodySolid_'+hit+'_s'+Math.floor(t));}
    }
  }
}
prev=null;
for(let f=0;f<=24*60;f++){
  const t=f/60;
  const fade=Math.min(1,t*1.6);
  update(t,fade*fade*(3-2*fade));
  armSteps(t,'main');
  if(!quick||[330,630,1050,1110].some(at=>Math.abs(f-at)<=2))sample(t);
  else {prev=null;prevBone=null;}
}
if(!quick){
  // Exercise the player's real cancellation clock, including the last frame
  // before the ordinary idle pose takes over. Pause shares the stop intent.
  const scene=avatar.root.parent;
  const towel=scene.getObjectByName('facewash-towel'),parked=towel.position.clone();
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  try{
    for(const stop of [24,.35,2.43,4.51,6.59,8.67,10.75,12.83,14.91,16.99,19.07,21.15,23.23,0,.5,1,1.5,2,...Array.from({length:24},(_,i)=>12+i*.5)]){
      const life=createLife({select:storyAt,host:{append(){},dataset:{}},begin:()=>structuredClone(place),stop(){}});
      assert.ok(life.ask('facewash'));
      life.settle();
      const frames=Math.max(1,Math.round(stop*60));
      if(stop!==24){prevElbows=null;prev=null;prevCloth=null;}
      for(let f=1;f<=frames;f++){
        life.tick(1/60,true,false);
        if(stop===24||f<frames-90)continue;
        const p=life.pose;
        update(p.t,p.weight);sample(p.t,'stop');
      }
      life.cancel();
      if(stop>0&&stop<24)assert.equal(life.pose.stow,0);
      for(let f=1;f<=275;f++){
        life.tick(1/60,false,false);
        const p=life.pose;
        update(p?.t,p?.weight,p?.stow);sample(stop,'stop',p?.stow);
      }
      assert.equal(life.pose,null);
      assert.equal(scene.getObjectByName('facewash-stream').visible,false);
      assert.equal(scene.getObjectByName('facewash-lever').rotation.z,0);
      assert.ok(towel.position.distanceTo(parked)<.01);
      scene.traverse(o=>{if(o.name==='facewash-drop')assert.equal(o.visible,false);});
      if(stop!==24)count('stopCases');
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
}
for(let side=0;side<2;side++)if(dryY[side].length)maxima['dryVerticalTravel'+side+'Cm']=Math.max(...dryY[side])-Math.min(...dryY[side]);
for(const r of Object.values(ranges))for(let i=0;i<2;i++)r[i]=+r[i].toFixed(3);
for(const k of Object.keys(maxima))maxima[k]=+maxima[k].toFixed(3);
return {routes,scale,ranges,maxima,worst,counts,jumps,hits,faceWorst,clearanceAt};
}

export function verifyFacewash(r,{quick=false}={}){
  const {ranges:g,maxima:m,counts:c}=r;
  assert.equal(r.routes.length,4);
  assert.equal(new Set(r.routes.map(p=>p.from.x+','+p.from.y)).size,4);
  assert.ok(c.washPalmContactFrames>0);
  assert.equal(c.washMissingPalmFrames??0,0);
  for(const part of ['Face','Nose','Eye'])assert.ok((m['dry'+part+'InsideCm']??0)<=(part==='Face'?.5:0));
  assert.ok(g.washPalmGapCm[0]>=-.5&&g.washPalmGapCm[1]<=1.5,JSON.stringify(g.washPalmGapCm));
  assert.ok((m.washFaceInsideCm??0)<=.5,JSON.stringify(m));
  assert.equal(m.washNoseInsideCm??0,0);
  assert.equal(m.washEyeInsideCm??0,0);
  assert.ok(g.towelGapCm[0]>=-.5&&g.towelGapCm[1]<=1.5,JSON.stringify(g.towelGapCm));
  assert.ok((m.towelInsideCm??0)<=.3);
  for(const part of ['nose','eye'])assert.ok((m['towel'+part+'InsideCm']??0)<=.3,part);
  for(const mode of quick?['main']:['main','stop'])for(const joint of ['Elbow','Sleeve'])
    assert.ok(m[mode+joint+'StepCm']<=4,mode+joint+' step');
  assert.ok((m.elbowAboveShoulderCm??0)<=0,'elbow above shoulder');
  if(!quick){
    assert.ok((m.fabricHandDepthCm??0)<=1.5,'cloth through hand');
    assert.equal(c.stopCases,41);
    assert.equal(c.missingGrip??0,0);
    assert.ok(g.towelGripCm[1]<=1.5);
    for(const k of ['towelGrip0Cm','towelGrip1Cm'])assert.ok(g[k][1]<=2,k);
    for(const side of [0,1]){
      const r=g['underPalm'+side+'Cm'];
      assert.ok(r&&r[0]>=-.3&&r[1]<=1.5,'under palm '+side+': '+JSON.stringify(r));
    }
    for(const k of ['clothforeheadCm','clotheyesCm','clothnoseCm','clothmouthCm'])assert.ok(g[k]?.[1]<=1.5,k);
    for(const side of [0,1])assert.ok(m['dryVerticalTravel'+side+'Cm']>=4);
    for(const key of ['returnElbowForwardCm','pickupElbowForwardCm','hangElbowForwardCm'])assert.ok(g[key][1]<=0,key);
    assert.ok(m.tapFlexDeg<45);
    assert.ok((m.tapElbowAboveShoulderCm??0)<=0);
    assert.ok((m.tapElbowAcrossBodyCm??0)<=0);
    for(const k of ['tapOnCm','tapOffCm'])assert.ok(g[k][1]<1,k);
    for(const mode of ['main','stop']){
      const between=g[mode+'ClothBetween'];
      assert.ok(between[0]>=0&&between[1]<=1);
      for(const side of [0,1])assert.ok(m[mode+'GripCenter'+side+'Cm']<=2,mode+' carried towel');
      assert.ok(m[mode+'ClothStepCm']<=4.5);
      assert.ok(m[mode+'HandStepCm']<=(mode==='stop'?4.5:8),mode+' hand step');
      assert.ok(m[mode+'FlexAbsDeg']<=75,mode+' wrist flexion');
      assert.ok(m[mode+'SideAbsDeg']<=30,mode+' wrist side');
    }
    assert.ok(m.plantedAnkleDriftCm<.5);
    assert.ok(g.cupHandStreamNearestCm[1]<=.85,JSON.stringify(g.cupHandStreamNearestCm));
    for(const k of Object.keys(c).filter(k=>/^(handSolid|bodySolid|missingTowel|handShirtHits|sleeveShirtHits|handHeadHits|sleeveHeadHits)/.test(k)))assert.equal(c[k],0,k);
  }
}
if(process.argv[1]?.endsWith('/life_facewash_probe.mjs')){
  const result=await probe();
  console.log(JSON.stringify(result,null,2));
  verifyFacewash(result);
}
