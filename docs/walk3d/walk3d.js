import * as T from 'three';
import {streetscape} from './streetscape.js';
import {buildPavement} from './pedestrian.js';
import {mountTrailMap} from './terrain_minimap.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import * as outdoor from './outdoor.js';
import {createSummitGrid} from './summit_grid.js';
import {loadStreamWorld} from './world-stream-loader.js';
import {WorldStreamCache} from './world-stream-cache.js';
import {makeDogRig} from '../dog_rig.js';
import {createWalkAvatar} from './owner_avatar.js';
import {createWorldLeashes,worldDogTip} from '../avatar_leashes.js';
import {createWalkSpace,placeWalkDog,repairWalkPath} from './dog_walk.js';

const params=new URLSearchParams(location.search),core=params.get('from')==='core';
const {world:sourceWorld,loadTile}=await loadStreamWorld();
const W={...sourceWorld,grid:createSummitGrid(sourceWorld)};
const $=id=>document.getElementById(id), V=T.Vector3, clamp=T.MathUtils.clamp;
const r=new T.WebGLRenderer({antialias:true});
r.setPixelRatio(Math.min(devicePixelRatio,1.5));
r.setSize(innerWidth,innerHeight);
document.body.append(r.domElement);
const scene=new T.Scene(), cam=new T.PerspectiveCamera(56,innerWidth/innerHeight,.1,820);
scene.background=new T.Color(0xcbe6ef);
scene.fog=new T.Fog(scene.background,185,780);
const ctl=new OrbitControls(cam,r.domElement);
ctl.maxPolarAngle=1.46;
ctl.minDistance=2.6;
ctl.maxDistance=1200;
ctl.enablePan=false;
scene.add(new T.HemisphereLight(0xfffaff,0xa7b68e,1.85));
const sun=new T.DirectionalLight(0xffefd7,2.05);
sun.position.set(-300,500,200);
scene.add(sun);
let seed=98;
const random=()=>((seed=seed*16807%2147483647)/2147483647);
const pick=a=>a[Math.floor(random()*a.length)];
const lambert=opts=>new T.MeshLambertMaterial(opts);
function mesh(geometry,material,parent=scene){
  const obj=new T.Mesh(geometry,material);
  parent.add(obj);
  return obj;
}
function polygon(p){
  return new T.ShapeGeometry(new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z)))).rotateX(-Math.PI/2);
}
const {nx,nz,step,x0,z0,h}=W.grid, sx=(nx-1)*step,sz=(nz-1)*step;
function inside(x,z,p){
  let hit=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
function nearest(x,z,[a,b],[c,d]){
  const dx=c-a,dz=d-b;
  const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
  return [Math.hypot(x-a-t*dx,z-b-t*dz),t];
}
// Lower every vertex of every terrain triangle touched by a water polygon.
const submerged=new Int16Array(h.length),bank=new Set();
for(const [wi,w] of W.water.entries()){
  const pool=w.n.includes('游泳池'), level=w.n==='大湖'?15.6:w.e+.25;
  const plane=mesh(polygon(w.p),new T.MeshPhongMaterial({
    color:pool?0x41d7e9:0x368ea5,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,shininess:72,specular:0x97d4d9,side:T.DoubleSide
  }));
  plane.position.y=level;
  plane.name=w.id;
  const xs=w.p.map(p=>p[0]),zs=w.p.map(p=>p[1]);
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=x0+i*step,z=z0+j*step;
    if(x<Math.min(...xs)-12||x>Math.max(...xs)+12||z<Math.min(...zs)-12||z>Math.max(...zs)+12)continue;
    const wet=inside(x,z,w.p);
    if(wet)submerged[j*nx+i]=wi+1;
    if(wet||w.p.some((p,k)=>nearest(x,z,p,w.p[(k+1)%w.p.length])[0]<=step*Math.SQRT2))
      {h[j*nx+i]=level-.06;bank.add(j*nx+i);}
  }
}
// Blend the DEM at lakeside road approaches. Preserve every flattened water vertex.
const approach=new Set();
for(const walk of W.sidewalks){
  for(let i=1;i<walk.p.length;i++){
    const [a,b]=walk.p[i-1],[c,d]=walk.p[i],n=Math.ceil(Math.hypot(c-a,d-b)/step);
    for(let j=0;j<=n;j++){
      const u=Math.round((a+(c-a)*j/n-x0)/step),v=Math.round((b+(d-b)*j/n-z0)/step);
      for(let m=u-2;m<=u+2;m++)for(let k=v-2;k<=v+2;k++){
        const index=k*nx+m;
        if(m>0&&m<nx-1&&k>0&&k<nz-1&&!bank.has(index))approach.add(index);
      }
    }
  }
}
for(let pass=0;pass<4;pass++){
  const previous=h.slice();
  for(const i of approach)h[i]=(previous[i]*2+previous[i-1]+previous[i+1]+previous[i-nx]+previous[i+nx])/6;
}
// Match PlaneGeometry's diagonal exactly, including on steep switchbacks.
function ground(x,z){
  const u=clamp((x-x0)/step,0,nx-1),v=clamp((z-z0)/step,0,nz-1);
  const i=Math.min(nx-2,Math.floor(u)),j=Math.min(nz-2,Math.floor(v));
  const a=j*nx+i,dx=u-i,dz=v-j;
  return dx+dz<=1?h[a]*(1-dx-dz)+h[a+1]*dx+h[a+nx]*dz:
    h[a+nx+1]*(dx+dz-1)+h[a+1]*(1-dz)+h[a+nx]*(1-dx);
}
const terrain=new T.PlaneGeometry(sx,sz,nx-1,nz-1).rotateX(-Math.PI/2).translate(x0+sx/2,0,z0+sz/2);
// Keep shoreline triangles, but omit interior faces to avoid far-depth interference.
const land=[];
for(let i=0;i<terrain.index.count;i+=3){
  const [a,b,c]=terrain.index.array.subarray(i,i+3);
  if(submerged[a]&&submerged[a]===submerged[b]&&submerged[b]===submerged[c]){
    const poly=W.water[submerged[a]-1].p;
    const attr=terrain.attributes.position;
    if(!poly.some(([x,z])=>x>=Math.min(attr.getX(a),attr.getX(b),attr.getX(c))&&
      x<=Math.max(attr.getX(a),attr.getX(b),attr.getX(c))&&
      z>=Math.min(attr.getZ(a),attr.getZ(b),attr.getZ(c))&&
      z<=Math.max(attr.getZ(a),attr.getZ(b),attr.getZ(c))))continue;
  }
  land.push(a,b,c);
}
terrain.setIndex(land);
const colors=[];
h.forEach((y,i)=>{
  terrain.attributes.position.setY(i,y);
  colors.push(...new T.Color(0xadc381).lerp(new T.Color(0x497849),clamp((y-23)/62,0,1)).multiplyScalar(.9+random()*.13).toArray());
});
terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3));
terrain.computeVertexNormals();
mesh(terrain,lambert({vertexColors:true}));

// Non-indexed material batches for streets, railings, stair treads and facades.
class Batch{
  pos=[];rgb=[];uv=[];
  tri(a,b,c,color){
    this.pos.push(...a,...b,...c);
    const rgb=new T.Color(color).toArray();
    this.rgb.push(...rgb,...rgb,...rgb);
  }
  quad(a,b,c,d,color,u,v){
    this.tri(a,b,c,color);this.tri(a,c,d,color);
    if(u)this.uv.push(0,0,u,0,u,v,0,0,u,v,0,v);
  }
  finish(opts={}){
    const geo=new T.BufferGeometry();
    for(const [name,arr,n] of [['position',this.pos,3],['color',this.rgb,3],['uv',this.uv,2]])
      if(arr.length)geo.setAttribute(name,new T.Float32BufferAttribute(arr,n));
    geo.computeVertexNormals();
    const obj=mesh(geo,lambert({vertexColors:true,side:T.DoubleSide,...opts}));
    this.pos=this.rgb=this.uv=null;
    return obj;
  }
}
const streets=new Batch(),paths=new Batch(),surfaces=[];
let details=new Batch();
const up=([x,y,z],dy)=>[x,y+dy,z];
function beam(a,b,width,height,color){
  const dx=b[0]-a[0],dz=b[2]-a[2],s=width/(2*Math.hypot(dx,dz)||1);
  const edge=(p,k)=>[p[0]-dz*s*k,p[1],p[2]+dx*s*k];
  const q=[edge(a,1),edge(b,1),edge(b,-1),edge(a,-1)];
  details.quad(...q,color);
  q.forEach((p,i)=>{
    const n=q[(i+1)%4];
    details.quad(p,n,up(n,-height),up(p,-height),color);
  });
}
for(const rd of W.roads){
  const steps=rd.k==='steps', arch=rd.n==='錦帶橋',bridge=rd.br||arch||rd.n==='九曲橋';
  const width=arch?3:rd.w;
  const paving=rd.w<4?paths:streets;
  const color=rd.w>=9?0x63686c:rd.w>=4?0x858989:0xc1ab86;
  for(let i=1;i<rd.p.length;i++){
    const a=rd.p[i-1],b=rd.p[i],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
    if(!L)continue;
    const at=(t,s=0)=>[a[0]+dx*t-dz*s/L,a[1]+dz*t+dx*s/L];
    const n=Math.ceil(L/(steps ? .38 : bridge ? .85 : 1.25));
    const deck=t=>ground(...a)*(1-t)+ground(...b)*t+.14+
      (arch?5.2*Math.sin(Math.PI*t):bridge&&rd.w<4?1.05:0);
    const stair=k=>Math.max(ground(...at(k/n)),ground(...at((k+1)/n)))+.14;
    if(bridge||steps)surfaces.push({a,b,width,y:bridge?deck:t=>stair(Math.min(n-1,Math.floor(t*n)))});
    const point=(t,s,y)=>{
      const [x,z]=at(t,s);
      return [x,y??ground(x,z)+(rd.w<4 ? .065:.11),z];
    };
    // Cover the wedge between adjacent ribbon segments at a street corner.
    if(!bridge&&!steps && i>1){
      const center=point(0,0);
      for(let j=0;j<12;j++){
        const rim=f=>{
          const x=a[0]+width*.5*Math.cos(f*Math.PI/6),z=a[1]+width*.5*Math.sin(f*Math.PI/6);
          return [x,ground(x,z)+(rd.w<4 ? .06:.105),z];
        };
        paving.tri(center,rim(j),rim(j+1),color);
      }
    }
    const lanes=Math.ceil(width/1.4);
    for(let k=0;k<n;k++){
      const t=k/n,u=(k+1)/n;
      if(bridge||steps){
        const y=bridge?deck(t):stair(k),Y=bridge?deck(u):y;
        const A=point(t,0,y),B=point(u,0,Y);
        beam(A,B,width,arch ? .52:bridge ? .28:.42,steps?(k%2?0xb09b81:0xc8b89e):arch?0xcb412c:0xa77651);
        if(bridge)for(const side of [-1,1]){
          const s=side*(width/2-.08),p=point(t,s,y),q=point(u,s,Y);
          const red=arch?0xb7261e:0x784931;
          for(const rise of [.48,1.04])beam(up(p,rise),up(q,rise),.105,.105,red);
          if(k%2===0||k===n-1){
            beam(up(p,1.12),up(point(t+.14/L,s,y),1.12),.15,arch?1.5:2.8,red);
          }
          if(arch){
            const low=f=>15.25+4.55*Math.sqrt(Math.max(0,1-(2*f-1)**2));
            beam(point(t,s,low(t)),point(u,s,low(u)),.32,.44,red);
            if(k%2===0)beam(p,point(t+.14/L,s,y),.2,Math.max(.2,y-low(t)),red);
          }
        }
      }else{
        for(let j=0;j<lanes;j++){
          const s=width*(j/lanes-.5),v=s+width/lanes;
          // Refine just the cells where a DEM crease would pierce the asphalt.
          const A=point(t,s),B=point(u,s),C=point(u,v),D=point(t,v);
          const mid=(t+u)/2,across=(s+v)/2,M=point(mid,across);
          if(M[1]>(A[1]+C[1])/2+.07){
            const E=point(mid,s),F=point(u,across),H=point(t,across),I=point(mid,v);
            paving.quad(A,E,M,H,color);paving.quad(E,B,F,M,color);
            paving.quad(M,F,C,I,color);paving.quad(H,M,I,D,color);
          }else paving.quad(A,B,C,D,color);
        }
        if(rd.w>=9&&k%6<3){
          const line=(f,s)=>up(point(f,s),.035);
          paving.quad(line(t,-.07),line(u,-.07),line(u,.07),line(t,.07),0xffdb80);
        }
      }
    }
  }
}
paths.finish({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
streets.finish({polygonOffset:true,polygonOffsetFactor:-1.1,polygonOffsetUnits:-4});
const pavement=buildPavement(W,Batch,ground,nearest);
function floorAt(x,z){
  let y=ground(x,z)+.125,best=Infinity;
  for(const s of surfaces){
    if(x<Math.min(s.a[0],s.b[0])-5||x>Math.max(s.a[0],s.b[0])+5||
       z<Math.min(s.a[1],s.b[1])-5||z>Math.max(s.a[1],s.b[1])+5)continue;
    const [d,t]=nearest(x,z,s.a,s.b);
    if(d<best&&d<=s.width/2){best=d;y=s.y(t);}
  }
  return Math.max(y,pavement(x,z)+.009);
}
// One repeating window bay per floor. Separate roof batch keeps the texture off caps.
const cv=document.createElement('canvas');
cv.width=cv.height=128;
const ctx=cv.getContext('2d');
for(const [c,x,y,w,d] of [
  ['#fff',0,0,128,128],['#ceccca',0,120,128,8],['#777879',23,24,82,66],
  ['#557384',27,29,74,58],['#93adba',27,29,74,15],['#ece9de',62,28,4,59],
  ['#ddd9cf',20,87,88,7],['#a9a6a1',20,94,88,3]
]){ctx.fillStyle=c;ctx.fillRect(x,y,w,d);}
const facade=new T.CanvasTexture(cv);
facade.colorSpace=T.SRGBColorSpace;
facade.wrapS=facade.wrapT=T.RepeatWrapping;
// Stable per-feature colours survive eviction and reload.
function featureHash(value){
  let h=2166136261;
  for(const c of String(value))h=Math.imul(h^c.charCodeAt(0),16777619);
  return h>>>0;
}
const buildingTints=[0xd5d1c9,0xebdaca,0xc9caca,0xd9bba6,0xd8cec2];
const buildingRoofs=[0x7c9290,0xaca9a1,0x9e705d,0x777d80];
function buildBuildings(items){
  const walls=new Batch(),savedDetails=details;
  details=new Batch();
  for(const b of items){
  if(['495675423','495675424'].includes(b.osm_id)){
    const x=b.p.reduce((s,p)=>s+p[0],0)/b.p.length;
    const z=b.p.reduce((s,p)=>s+p[1],0)/b.p.length;
    const corners=b.p.map(([a,c])=>[a,16.73,c]);
    details.quad(...corners,0xab815d);
    corners.forEach((p,i)=>{
      const q=corners[(i+1)%4];
      beam(up(p,3),[p[0]+.25,19.73,p[2]],.25,5,0x943b28);
      beam(p,q,.25,.4,0x966743);
      details.tri(up(p,3),up(q,3),[x,21.85,z],0x405969);
    });
    continue;
  }
  const home=b.osm_id==='480862188'; // nearest footprint to the anchor
  const hash=featureHash(b.id);
  const tint=home?0xffbe57:buildingTints[hash%buildingTints.length];
  const roof=home?0xbf6734:buildingRoofs[(hash>>>8)%buildingRoofs.length];
  const base=Math.min(b.b,...b.p.map(p=>ground(...p)))-.3;
  const top=Math.max(b.b,...b.p.map(p=>ground(...p)))+b.h;
  const levels=b.levels||Math.max(1,Math.round(b.h/3.1));
  b.p.forEach(([x,z],i)=>{
    const [X,Z]=b.p[(i+1)%b.p.length];
    walls.quad([x,base,z],[X,base,Z],[X,top,Z],[x,top,z],tint,
      Math.max(1,Math.round(Math.hypot(X-x,Z-z)/3.4)),levels);
    beam([x,top+.27,z],[X,top+.27,Z],.23,.36,roof);
  });
  const cap=polygon(b.p),pos=cap.attributes.position;
  const pt=i=>[pos.getX(cap.index.getX(i)),top,pos.getZ(cap.index.getX(i))];
  for(let i=0;i<cap.index.count;i+=3)details.tri(pt(i),pt(i+1),pt(i+2),roof);
  if(levels>=3){
    const [x,z]=b.p.reduce(([a,c],[u,v])=>[a+u/b.p.length,c+v/b.p.length],[0,0]);
    if(inside(x,z,b.p))beam([x-1,top+1.5,z],[x+1,top+1.5,z],2.1,1.5,tint);
  }
  cap.dispose();
  }
  const objects=[];
  if(walls.pos.length)objects.push(walls.finish({map:facade}));
  if(details.pos.length)objects.push(details.finish());
  details=savedDetails;
  return objects;
}
if(details.pos.length)details.finish();

// Each tree is a single instance including its trunk. Share geometry across tiles.
function painted(g,color){
  const geo=g.index?g.toNonIndexed():g;
  const rgb=new T.Color(color).toArray(),arr=[];
  for(let i=0;i<geo.attributes.position.count;i++)arr.push(...rgb);
  geo.setAttribute('color',new T.Float32BufferAttribute(arr,3));
  return geo;
}
const types=[
  new T.IcosahedronGeometry(3.8,0).scale(1,1.15,1),
  new T.DodecahedronGeometry(3.5,0).scale(1.12,.94,1),
  new T.ConeGeometry(3.2,8.5,7)
].map((c,i)=>mergeGeometries([
  painted(new T.CylinderGeometry(.18,.33,5.8,5).translate(0,2.3,0),0x79593a),
  painted(c.translate(0,6.1,0),[0x4a8447,0x64974a,0x346d49][i])
]));
const treeMat=lambert({vertexColors:true});
function buildScenery(data){
  const group=new T.Group();
  for(const obj of buildBuildings(data.buildings))group.add(obj);
  const savedDetails=details;
  details=new Batch();
  try{
    const {points,lines,derived}=data.details;
    streetscape({...W,details:{points:[...points,...data.refs],lines,derived}},
      group,painted,ground,floorAt,beam,nearest);
    if(details.pos.length)group.add(details.finish());
  }finally{details=savedDetails;}
  const byType=[[],[],[]];
  for(const p of data.trees)byType[p[2]].push(p);
  byType.forEach((points,type)=>{
    if(!points.length)return;
    const grove=new T.InstancedMesh(types[type],treeMat,points.length);
    points.forEach(([x,z,,s],i)=>{
      const hash=featureHash(x+','+z);
      const matrix=new T.Matrix4().makeRotationY(hash/4294967296*Math.PI*2).scale(new V(s,s,s));
      grove.setMatrixAt(i,matrix.setPosition(x,ground(x,z),z));
      grove.setColorAt(i,new T.Color().setScalar(.64+((hash>>>8)/16777216)*.58));
    });
    grove.computeBoundingSphere();group.add(grove);
  });
  scene.add(group);
  return group;
}
function disposeScenery(group){
  scene.remove(group);
  group.traverse(obj=>{
    if(!obj.isMesh)return;
    if(!types.includes(obj.geometry))obj.geometry.dispose();
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const mat of materials){
      if(mat===treeMat)continue;
      if(mat.map&&mat.map!==facade)mat.map.dispose();
      mat.dispose();
    }
    if(obj.isInstancedMesh)obj.dispose();
  });
}
const scenery=new WorldStreamCache({tiles:W.stream.tiles,load:loadTile,
  build:buildScenery,dispose:disposeScenery});

const labels=[];
function label(txt,x,z,dy,route=-1){
  const c=document.createElement('canvas');
  c.width=512;c.height=80;
  const g=c.getContext('2d');
  g.font='bold 38px PingFang TC,sans-serif';
  const width=Math.min(510,g.measureText(txt).width+38);
  g.fillStyle='#fffffff0';g.beginPath();g.roundRect(256-width/2,7,width,66,17);g.fill();
  g.textAlign='center';g.fillStyle=route<0?'#164039':(W.routes[route]?.color||'#156555');
  g.fillText(txt,256,53,474);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const sp=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,depthWrite:false,fog:false}));
  sp.position.set(x,floorAt(x,z)+dy,z);sp.renderOrder=5;
  scene.add(sp);labels.push({sp,route});
}
const outdoorRoutes=core?[0,1].map(id=>outdoor.createOutdoorRoute(W,id)):null;
const outdoorRoute=outdoorRoutes?.[0];
label('家',...(core?outdoorRoute.home:[0,0]),13);
for(const p of W.poi)label(p.n,...p.p,10);
const walkSpace=createWalkSpace(W);
const routes=W.routes.map((original,id)=>{
  const selected=outdoorRoutes?.[id];
  const source=selected?{...original,p:selected.points,wps:selected.wps}:original;
  const repaired=repairWalkPath(source.p,W,walkSpace);
  const rt={...source,p:repaired.points};
  const dist=[0];
  let len=0,prev=0;
  for(let i=1;i<rt.p.length;i++){
    const [x,z]=rt.p[i-1],[X,Z]=rt.p[i],L=Math.hypot(X-x,Z-z);
    dist.push(len+=L);
  }
  const line=new T.Group(),material=new T.LineBasicMaterial({color:rt.color});
  const chunks=new Map(),chunkSize=250,count=Math.ceil(len/chunkSize);
  scene.add(line);
  const stops=rt.wps.map(([name,x,z])=>{
    const index=source.p.findIndex(([a,b],i)=>i>=prev&&a===x&&b===z);
    if(index<0)throw Error('找不到路標 '+name);
    prev=index+1;
    const mapped=repaired.indices[index];
    label(name,...rt.p[mapped],6,id);
    return {name,d:dist[mapped]};
  });
  stops.push({name:'家',d:len});
  function sample(d){
    d=clamp(d,0,len);
    let i=1,hi=dist.length-1;
    while(i<hi){
      const mid=(i+hi)>>>1;
      if(dist[mid]<d)i=mid+1;else hi=mid;
    }
    const [x,z]=rt.p[i-1],[X,Z]=rt.p[i],u=(d-dist[i-1])/(dist[i]-dist[i-1]||1);
    return new V(x+(X-x)*u,0,z+(Z-z)*u);
  }
  function remove(k){
    const obj=chunks.get(k);
    line.remove(obj);obj.geometry.dispose();chunks.delete(k);
  }
  function clearChunks(){for(const k of chunks.keys())remove(k);lastChunkKey='';}
  let lastChunkKey='';
  function updateChunks(d,air){
    const current=Math.min(count-1,Math.floor(d/chunkSize));
    const key=current+':'+air;
    if(key===lastChunkKey)return;
    for(const k of chunks.keys())if(!air&&Math.abs(k-current)>2)remove(k);
    const missing=Array.from({length:count},(_,k)=>k)
      .filter(k=>(air||Math.abs(k-current)<=2)&&!chunks.has(k))
      .sort((a,b)=>Math.abs(a-current)-Math.abs(b-current));
    if(!missing.length){lastChunkKey=key;return;}
    // Build one short section per frame, including when switching to aerial view.
    for(const k of missing.slice(0,1)){
      const start=k*chunkSize,end=Math.min(len,start+chunkSize),n=Math.ceil((end-start)/.7);
      const points=[];
      for(let j=0;j<=n;j++){
        const p=sample(start+(end-start)*j/n);
        points.push(p.x,floorAt(p.x,p.z)+.075,p.z);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
      const obj=new T.Line(geo,material);
      line.add(obj);chunks.set(k,obj);
    }
  }
  return {rt,len,stops,line,sample,updateChunks,clearChunks};
});
if(core){
  outdoor.addOutdoorSigns(T,scene,outdoorRoute,floorAt);
}

// Rig boundary. Each factory returns a Y-up, -Z-forward group with pose(phase,sniff).
function part(parent,geo,color,x,y,z){
  const obj=mesh(geo,lambert({color}),parent);
  obj.position.set(x,y,z);
  return obj;
}
function oval(parent,color,x,y,z,a,b,c){
  return part(parent,new T.SphereGeometry(1,12,8),color,x,y,z).scale.set(a,b,c);
}
function createWalker(){
  const g=new T.Group(),skin=0xedbe96,limbs=[];
  part(g,new T.CylinderGeometry(.2,.225,.66,12),0x34648b,0,1.16,0);
  oval(g,skin,0,1.64,0,.14,.18,.15);
  oval(g,0x343436,0,1.72,.025,.153,.13,.155);
  oval(g,0xd0954f,0,1.21,.2,.165,.23,.08);
  for(const s of [-1,1]){
    const leg=new T.Group();leg.position.set(s*.11,.86,0);g.add(leg);limbs.push(leg);
    part(leg,new T.CylinderGeometry(.084,.065,.77,8),0x334354,0,-.385,0);
    oval(leg,0x263137,0,-.8,-.05,.085,.06,.145);
    oval(g,skin,s*.26,1.17,0,.06,.29,.065);
    oval(g,0x34648b,s*.236,1.37,0,.082,.15,.09);
  }
  g.userData.pose=phase=>limbs.forEach((l,i)=>l.rotation.x=Math.sin(phase+i*Math.PI)*.39);
  return g;
}
// The shared rig is authored in centimetres with its head on local +X.
const dogItems=[
  {id:'狗-1',name:'瑪吉',w:24,d:58,h:42},
  {id:'狗-2',name:'莎拉',w:23,d:55,h:40}
];
const owner=createWalkAvatar({THREE:T,scene,fallback:createWalker()});
const man=owner.root,dogs=dogItems.map(item=>{
  const {root}=makeDogRig(T,item);
  root.scale.setScalar(.01);
  root.userData.id=item.id;
  return root;
});
scene.add(...dogs);
const leashSystem=createWorldLeashes({THREE:T,scene,scale:.01});
const leashes=leashSystem.meshes;
const hands=[new V(-.26,.94,0),new V(.26,.94,0)];
const tips=[new V(),new V()];
let dogTime=0,dogSign=1;

const updateTrailMap=mountTrailMap({...W,routes:routes.map(r=>r.rt)},
  {sharedRoutes:core?[0,1]:[]});
// Contact shadows ground the figures without a second shadow render pass.
const shadowCanvas=document.createElement('canvas');
shadowCanvas.width=shadowCanvas.height=64;
const shadowCtx=shadowCanvas.getContext('2d'),grad=shadowCtx.createRadialGradient(32,32,1,32,32,32);
grad.addColorStop(0,'#10201688');grad.addColorStop(1,'#10201600');
shadowCtx.fillStyle=grad;shadowCtx.fillRect(0,0,64,64);
const shadowMat=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false});
const shadows=[man,...dogs].map((o,i)=>mesh(new T.PlaneGeometry(i ? .57:.85,i ? .95:.7).rotateX(-Math.PI/2),shadowMat));
const buttons=document.querySelectorAll('[data-r]'),modes=['跟隨','第一人稱','瑪吉視角','空拍','莎拉視角'];
let R=0,done=0,next=0,playing=false,pause=0,phase=0,speed=2,mode=0,snap=true;
let manual=false,followRadius=6.3,travelSign=1,coreYaw=null;
const held=new Map();
function seek(distance){
  done=clamp(distance,0,routes[R].len);pause=phase=0;snap=true;
  next=routes[R].stops.findIndex(s=>s.d>done);
  if(next<0)next=routes[R].stops.length-1;
}
function select(i){
  if(!Number.isInteger(i)||i<0||i>=(core?2:routes.length))return;
  R=i;playing=false;seek(0);
  held.clear();travelSign=1;coreYaw=null;dogSign=1;dogTime=0;
  manual=false;followRadius=6.3;
  dogs.forEach(dog=>{delete dog.userData.yaw;});
  buttons.forEach((b,k)=>{
    b.classList.toggle('on',k===i);
    b.setAttribute('aria-pressed',k===i);
  });
  routes.forEach((rt,k)=>rt.line.visible=k===i);
  routes.forEach((rt,k)=>{if(k!==i)rt.clearChunks();});
  $('seek-control').style.setProperty('--seek-color',routes[i].rt.color);
}
buttons.forEach(b=>b.onclick=()=>{
  const i=Number(b.dataset.r);
  select(i);
  const url=new URL(location.href);
  url.searchParams.set('route',String(i+1));
  url.searchParams.delete('stop');url.searchParams.delete('metres');
  history.replaceState(null,'',url);
});
$('reset').onclick=()=>select(R);
$('play').onclick=()=>{
  if(done>=routes[R].len)seek(0);
  if(core)travelSign=1;
  playing=!playing;
};
$('seek').oninput=e=>seek(routes[R].len*e.target.value/10000);
$('spd').onclick=()=>{
  speed=speed>=16?1:speed*2;
  $('spd').textContent='速度 ×'+speed;
};
$('cam').onclick=()=>{
  const order=core?[0,1,2,4]:[0,1,2,4,3];
  mode=order[(order.indexOf(mode)+1)%order.length];snap=true;
  $('cam').textContent='視角：'+modes[mode];
  ctl.enabled=mode===0||mode===3;ctl.enablePan=mode===3;
  cam.near=mode===3?3:(mode===2||mode===4)?.035:.1;
  cam.far=mode===3?2700:820;
  scene.fog.near=mode===3?1100:185;
  scene.fog.far=mode===3?2550:780;
  cam.updateProjectionMatrix();
};
select(0);
const reportProgress=outdoor.createProgressReporter(window);
if(core)$('outdoor-return').href=outdoor.returnHref(params);
if(core){
  for(const [id,sign] of [['backward',-1],['forward',1]]){
    const b=$(id);
    b.addEventListener('pointerdown',e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId);
      held.set('pointer'+e.pointerId,sign);playing=false;
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])
      b.addEventListener(event,e=>held.delete('pointer'+e.pointerId));
  }
  const keys={ArrowUp:1,w:1,ArrowDown:-1,s:-1};
  addEventListener('keydown',e=>{
    const buttonSign=e.target===$('forward')?1:e.target===$('backward')?-1:0;
    const sign=(e.key===' '||e.key==='Enter')&&buttonSign?buttonSign:keys[e.key]??keys[e.key.toLowerCase()];
    if(!sign||e.altKey||e.ctrlKey||e.metaKey||e.target?.matches?.('input,textarea,select'))return;
    e.preventDefault();held.set('key'+e.code,sign);playing=false;
  });
  addEventListener('keyup',e=>held.delete('key'+e.code));
  addEventListener('blur',()=>held.clear());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)held.clear();});
}
ctl.addEventListener('start',()=>manual=true);
ctl.addEventListener('end',()=>{
  manual=false;
  if(mode===0)followRadius=clamp(cam.position.distanceTo(ctl.target),3.5,26);
});
const stats=$('stats');
stats.hidden=!params.has('stats');
// Unobstructed photo view retains attribution.
if(params.has('photo')){
  $('ui').style.display='none';
  $('mini').style.display='none';
}
if(params.has('route'))select(clamp(Number(params.get('route'))-1||0,0,core?1:routes.length-1)|0);
if(params.has('stop'))seek(routes[R].stops[Number(params.get('stop'))-1]?.d||0);
if(params.has('metres'))seek(clamp(Number(params.get('metres'))||0,0,routes[R].len));
if(!core&&params.has('air'))for(let i=0;i<3;i++)$('cam').click();
let frames=0,last=performance.now(),fps=0,maxCalls=0;
const clock=new T.Clock();
function loop(){
  const dt=Math.min(.12,clock.getDelta()),rt=routes[R];
  const before=done;
  const input=core&&held.size?Math.sign([...held.values()].reduce((a,b)=>a+b,0)):0;
  if(input){
    playing=false;pause=0;travelSign=input;
    done=outdoor.advanceManual(done,input,dt,rt.len);
    next=rt.stops.findIndex(s=>s.d>done+.001);
    if(next<0)next=rt.stops.length-1;
  }else if(playing){
    if(pause>0)pause=Math.max(0,pause-dt);
    else{
      if(core)travelSign=1;
      done=Math.min(rt.len,done+dt*1.3*speed);
      if(done>=rt.len)playing=false;
      else if(done>=rt.stops[next].d){
        done=rt.stops[next++].d;pause=2.4;
      }
    }
  }
  const moving=done!==before;
  phase=moving?phase+Math.abs(done-before)*5:phase*Math.exp(-dt*14);
  const p=rt.sample(done);
  let dir;
  if(core){
    dir=rt.sample(done+travelSign*1.6).sub(p);
    if(dir.lengthSq()<.001)dir.copy(p).sub(rt.sample(done-travelSign*1.6));
    const yaw=Math.atan2(dir.x,dir.z);
    coreYaw=snap||coreYaw===null?yaw:outdoor.approachAngle(coreYaw,yaw,dt);
    dir.set(Math.sin(coreYaw),0,Math.cos(coreYaw));
  }else{
    dir=rt.sample(done+1.6).sub(rt.sample(done-1.6));
    if(dir.lengthSq()<.001)dir.copy(rt.sample(done+.4).sub(p));
    dir.normalize();
  }
  p.y=floorAt(p.x,p.z);
  reportProgress(performance.now(),{
    routeIndex:R,distance:done,total:rt.len,x:p.x,z:p.z,elevation:p.y
  });
  rt.updateChunks(done,mode===3);
  const ownerHands=owner.update({position:p,direction:dir,walking:moving,visible:mode!==1,dt});
  dogTime+=dt;
  const sign=core?travelSign:1,reverse=sign!==dogSign;
  dogSign=sign;
  const placements=[];
  dogs.forEach((dog,k)=>{
    const placement=placeWalkDog({
      sample:rt.sample,total:rt.len,distance:done,sign,index:k,space:walkSpace,
      other:placements[0]
    });
    placements.push(placement);
    if(!placement){
      // A blocked route can leave no safe spot for this dog.
      dog.visible=false;
      return;
    }
    const {x,z,dx,dz}=placement;
    dog.position.set(x,floorAt(x,z),z);
    const yaw=Math.atan2(-dz,dx);
    dog.rotation.y=snap||reverse||dog.userData.yaw===undefined?yaw:
      outdoor.approachAngle(dog.userData.yaw,yaw,dt);
    dog.userData.yaw=dog.rotation.y;
    const sniff=!moving&&(pause>0||Math.sin(dogTime*.72+k*2)> .65);
    dog.userData.update(dt,{
      state:snap?'stand':moving?'walk':sniff?'eat':'idle',
      standImmediate:snap,
      speed:moving?Math.abs(done-before)/Math.max(dt,.001)*100:0,
      phase:phase*1.6+k*1.9,
      viewTarget:{x:dog.position.x+(p.x-x)*100,z:dog.position.z+(p.z-z)*100}
    });
    dog.visible=!(mode===2&&k===0||mode===4&&k===1);
  });
  if(ownerHands) { hands[0].copy(ownerHands[0]); hands[1].copy(ownerHands[1]); }
  dogs.forEach((dog,k)=>{
    if(!placements[k])return;
    dog.updateMatrixWorld(true);
    const tip=worldDogTip(T,dog,dogItems[k]);
    if(tip)tips[k].copy(tip);
  });
  if(ownerHands&&placements.every(Boolean)){
    leashSystem.update({hands,tips});
    placements.forEach((q,k)=>{
      if(!walkSpace.clearLine(p.x,p.z,q.x,q.z))leashes[k].visible=false;
    });
    // The selected dog's own leash can cross its lens.
    if(mode===2)leashes[0].visible=false;
    if(mode===4)leashes[1].visible=false;
  }else leashSystem.hide();
  [man,...dogs].forEach((actor,i)=>{
    shadows[i].visible=actor.visible;
    shadows[i].position.copy(actor.position);shadows[i].position.y+=.034;
    shadows[i].rotation.y=actor.rotation.y+(i?Math.PI/2:0);
  });
  if(mode===0){
    const aim=p.clone().addScaledVector(dir,.4);aim.y+=.9;
    if(snap){
      followRadius=6.3;cam.position.copy(p).addScaledVector(dir,-5.6);cam.position.y+=2.8;
    }else{
      cam.position.add(aim.clone().sub(ctl.target));
      if(moving&&!manual){
        const radius=followRadius;
        const want=aim.clone().addScaledVector(dir,-radius*.943);
        want.y+=radius*.333;
        cam.position.lerp(want,1-Math.exp(-dt*4));
      }
    }
    // Keep the view above rising ground behind the walker on descents.
    for(const fraction of [.4,.7,1]){
      const test=aim.clone().lerp(cam.position,fraction);
      const clearance=ground(test.x,test.z)+.65-test.y;
      if(clearance>0)cam.position.y+=clearance/fraction;
    }
    ctl.target.copy(aim);ctl.update();
  }else if(mode===3){
    if(snap){ctl.target.copy(p);cam.position.copy(p).add(new V(30,220,135));}
    const near=cam.position.distanceTo(ctl.target)>60?3:.2;
    if(cam.near!==near){cam.near=near;cam.updateProjectionMatrix();}
    ctl.update();
  }else if(mode===1){
    cam.position.copy(p);cam.position.y+=1.63;
    const aim=p.clone().addScaledVector(dir,5);
    aim.y=floorAt(aim.x,aim.z)+1.35;
    cam.lookAt(aim);
  }else{
    const k=mode===2?0:1,dog=dogs[k];
    const forward=new V(1,0,0).applyAxisAngle(new V(0,1,0),dog.rotation.y);
    // Eye position is about 30 cm above the path, just ahead of the head.
    cam.position.copy(dog.position).addScaledVector(forward,.30);
    if(!walkSpace.safe(cam.position.x,cam.position.z,.05))
      cam.position.copy(dog.position);
    cam.position.y=Math.max(dog.position.y+.30,floorAt(cam.position.x,cam.position.z)+.10);
    const aim=cam.position.clone().addScaledVector(forward,4);
    aim.y+=.04;
    cam.lookAt(aim);
  }
  snap=false;
  cam.updateMatrixWorld();
  // Fetch around the walker and 250 m along either direction of the route.
  const ahead=rt.sample(Math.min(rt.len,done+250));
  const behind=rt.sample(Math.max(0,done-250));
  scenery.update([p,ahead,behind],mode===3,R,mode===3?cam.position:null);
  const shown=[];
  for(const {sp,route} of labels){
    const d=sp.position.distanceTo(cam.position);
    const loc=sp.position.clone().project(cam);
    sp.visible=(route===R||route<0)&&d<(mode===3?650:route===R?185:105)&&
      loc.z<1&&loc.z>0&&Math.abs(loc.x)<.94&&Math.abs(loc.y)<.94&&
      !shown.some(v=>Math.abs(v.x-loc.x)*innerWidth<300&&Math.abs(v.y-loc.y)*innerHeight<65);
    if(sp.visible){
      shown.push(loc);
      const size=d*85/innerHeight;
      sp.scale.set(size,size*80/512,1);
    }
  }
  const stop=rt.stops[next];
  const peakNote=core&&outdoor.nearSummit(rt.stops,done)?
    '\n山頂標高 '+outdoor.summit.elevation.toFixed(1)+' m（地形模型約 '+
    ground(...outdoor.project(outdoor.summit.lat,outdoor.summit.lon,W.origin)).toFixed(1)+' m）':'';
  // Show the hike source's published distance in core mode. Movement and
  // chunking use the sidewalk-adjusted polyline length.
  const displayTotal=core?outdoor.hikeDistances[R]:rt.len;
  const displayDone=core?done/rt.len*displayTotal:done;
  const text=rt.rt.name+'　'+(displayDone/1000).toFixed(2)+' / '+(displayTotal/1000).toFixed(2)+' km　海拔 '+Math.round(p.y)+' m\n'+
    (done>=rt.len?'已回到家':(pause?'停下聞聞 · ':'')+'下一站 '+stop.name+'　'+Math.ceil(stop.d-done)+' m')+peakNote;
  if($('info').textContent!==text)$('info').textContent=text;
  const playText=playing?'Ⅱ 暫停':done>=rt.len?'再走一次':'▶ 出發';
  if($('play').textContent!==playText)$('play').textContent=playText;
  if(core){
    const link=$('outdoor-return'),complete=done>=rt.len;
    if(link.classList.contains('complete')!==complete){
      link.classList.toggle('complete',complete);
      link.textContent=complete?'完成散步 · 返回大樓':'返回大樓';
    }
  }
  const seekValue=Math.round(10000*done/rt.len);
  if($('seek').value!==String(seekValue)){
    $('seek').value=seekValue;
  }
  const progress=(100*seekValue/10000)+'%';
  const seekControl=$('seek-control');
  if(seekControl.dataset.progress!==progress){
    seekControl.dataset.progress=progress;
    seekControl.style.setProperty('--seek-progress',progress);
    $('seek').setAttribute('aria-valuetext',Math.round(100*seekValue/10000)+'%');
  }
  updateTrailMap({routeIndex:R,distance:done,total:rt.len,x:p.x,z:p.z,elevation:p.y});
  r.render(scene,cam);
  frames++;maxCalls=Math.max(maxCalls,r.info.render.calls);
  const now=performance.now();
  if(!stats.hidden&&!stats.textContent)stats.textContent=r.info.render.calls+' calls';
  if(now-last>=1000){
    fps=Math.round(frames*1000/(now-last));last=now;frames=0;
    if(!stats.hidden)stats.textContent=r.info.render.calls+' calls · peak '+maxCalls+' · '+fps+' fps';
  }
  requestAnimationFrame(loop);
}
window.__walk={scene,cam,routes,renderer:r,select,seek,man,dogs,leashes,get fps(){return fps}};
addEventListener('resize',()=>{
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight);
});
loop();
