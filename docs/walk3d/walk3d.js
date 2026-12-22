import {curbReply,curbExpression} from './curb_reply.js';
import {expressive} from '../motion_polish.js';
import {curbLook} from './fetch_focus.js';
import {pawSlope} from './paw_slope.js';
import {vehicleCycle} from './vehicle_signal.js';
import {lensFloor,outings,crossings,signalStep,curbPose,formation,scentAhead,streetAttention} from './outing.js';
import {measurePath} from '../world/mobility_paths.js';
import {followFocus,fadeObstruction} from '../world/walk_fade.js';
import {createQualityGuard} from '../world/journey_quality.js';
import {createJourneyAudio} from '../world/journey_audio.js';
import * as T from 'three';
import {createJourneyStreetView} from '../world/journey_streetview.js';
import {streetscape,streetPrototype} from './streetscape.js';
import {buildPavement} from './pedestrian.js';
import {SpatialBatch,updateSpatialVisibility} from './spatial-batch.js';
import {buildRoadGeometry,emitBeam} from './road-geometry.js';
import {mountTrailMap} from './terrain_minimap.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import * as outdoor from './outdoor.js';
import {createSummitGrid} from './summit_grid.js';
import {loadStreamWorld} from './world-stream-loader.js';
import {WorldStreamCache} from './world-stream-cache.js';
import {makeDogRig} from '../dog_rig.js';
import {fetchArms,fetchEyes,scentView,curbView} from './fetch_view.js';
import {pickupBeat,PICKUP_TIME} from './fetch_throw.js';
import {createWalkAvatar} from './owner_avatar.js';
import {createWalker} from './walker_fallback.js';
import {seekPosition,seekDistance,seekPercent} from './seek_progress.js';
import {createWorldLeashes,worldDogTip} from '../avatar_leashes.js';
import {createWalkSpace,guideWalkDog,placeWalkDog,repairWalkPath} from './dog_walk.js';
import {createFacade,createBuildingBuilder,featureHash} from './building-geometry.js';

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
  finish(opts={},material){
    const geo=new T.BufferGeometry();
    for(const [name,arr,n] of [['position',this.pos,3],['color',this.rgb,3],['uv',this.uv,2]])
      if(arr.length)geo.setAttribute(name,new T.Float32BufferAttribute(arr,n));
    geo.computeVertexNormals();
    const obj=mesh(geo,material||lambert({vertexColors:true,side:T.DoubleSide,...opts}));
    this.pos=this.rgb=this.uv=null;
    return obj;
  }
}
const streets=new SpatialBatch(Batch),paths=new SpatialBatch(Batch),surfaces=[];
let details=new SpatialBatch(Batch);
const up=([x,y,z],dy)=>[x,y+dy,z];
function beam(a,b,width,height,color){emitBeam(details,a,b,width,height,color);}
buildRoadGeometry(W,{streets,paths,surfaces,ground,beam});
const roadMeshes=[
  ...paths.finish({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
  ...streets.finish({polygonOffset:true,polygonOffsetFactor:-1.1,polygonOffsetUnits:-4}),
  ...details.finish()
];
details=new Batch();
const pavement=buildPavement(W,new SpatialBatch(Batch),ground,nearest,
  objects=>roadMeshes.push(...objects));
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
const facade=createFacade(T);
const buildBuildings=createBuildingBuilder(T,ground,facade);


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
const treeMat=fadeObstruction(lambert({vertexColors:true}));
const junctionLights=new Set(),vehiclePhase=vehicleCycle();
function buildScenery(data){
  const group=new T.Group();
  for(const obj of buildBuildings(data.buildings))group.add(obj);
  const savedDetails=details;
  details=new Batch();
  try{
    const {points,lines,derived}=data.details;
    streetscape({...W,details:{points:[...points,...data.refs],lines,derived}},
      group,painted,ground,floorAt,beam,nearest,params.get("life")!=="0");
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
  const lamp=group.getObjectByName('vehicle_signal');
  if(lamp){
    const update=lamp.geometry.userData.setSignal;
    junctionLights.add(update);
    lamp.addEventListener('dispose',()=>junctionLights.delete(update));
  }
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
// Failure of the optional park module must not prevent the base hike loading.
const game=await import('./park_game.js').catch(error=>{
  console.warn('Park game unavailable, using the bridge endpoint',error);
  return null;
});
const {meadowRoute,parkBeat,parkDog,PLAY_SECONDS,returnStep}=game??{};
const routes=[...W.routes,...outings(W).map(r=>r.park&&game&&params.get('life')!=='0'?meadowRoute(W,r):r)].map((original,id)=>{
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
  stops.push({name:rt.park?'大湖公園・Park':'家・Home',d:len});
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
  return {rt,len,zones:crossings(rt.p,W.crosswalks),path:measurePath(rt.p),stops,line,sample,updateChunks,clearChunks};
});
if(core){
  outdoor.addOutdoorSigns(T,scene,outdoorRoute,floorAt);
}

// Rig boundary. Each factory returns a Y-up, -Z-forward group with pose(phase,sniff).
// The shared rig is authored in centimetres with its head on local +X.
const dogItems=[
  {id:'狗-1',name:'瑪吉',w:24,d:58,h:42},
  {id:'狗-2',name:'莎拉',w:23,d:55,h:40}
];
const owner=createWalkAvatar({THREE:T,scene,fallback:createWalker(T)});
const eyes=fetchEyes(T),glance=scentView(T),checkDogs=curbView(T);
let armsView;
const man=owner.root,dogs=dogItems.map(item=>{
  const {root}=makeDogRig(T,item);
  root.userData.setHarness(true); // always on the leash out here
  root.scale.setScalar(.01);
  root.userData.id=item.id;
  return root;
});
scene.add(...dogs);
const replies=dogs.map(dog=>curbReply(T,dog));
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
const shadowUp=new V(0,1,0),shadowNormal=new V();
const shadows=[man,...dogs].map((o,i)=>mesh(new T.PlaneGeometry(i ? .57:.85,i ? .95:.7).rotateX(-Math.PI/2),shadowMat));
const audio=createJourneyAudio();
let lake=null,watchLake=false,closeLens=null,watchFetch=false;
const closeButton=$('closeFetch');
function setFetch(on){
  if(on&&watchLake)setLake(false);
  watchFetch=on;
  closeButton.setAttribute('aria-pressed',String(on));
  closeButton.textContent=on?'跟隨・Follow':'玩球近景・Close';
}
closeButton.onclick=()=>setFetch(!watchFetch);
const lakeButton=$('lake'),lilyButton=$('lilies');
function setLake(on){
  if(on&&watchFetch)setFetch(false);
  watchLake=on;
  lakeButton.setAttribute('aria-pressed',String(on===true));
  lilyButton.setAttribute('aria-pressed',String(on==='lilies'));
  lakeButton.textContent=on===true?'跟隨・Follow':'賞鴨・Ducks';
  lilyButton.textContent=on==='lilies'?'跟隨・Follow':'睡蓮・Lilies';
}
lakeButton.onclick=()=>setLake(watchLake!==true);
lilyButton.onclick=()=>setLake(watchLake==='lilies'?false:'lilies');
let updateTracks,updateFeet=null,updateClips=null,attachClip=null,updateCuffs=null,updateWeave=null,updateNames=null;
let neighbour=null,street=null,streetText=null,garden=null,gameTime=0,returning=false;
let dark=params.has('night'),rain=params.has('rain');
if(!game)$('night').disabled=$('rain').disabled=true;
function skyControls(){
  $('night').textContent=dark?'夜晚・Night':'白天・Day';
  $('rain').textContent=rain?'雨天・Rain':'晴天・Clear';
  $('night').setAttribute('aria-pressed',String(dark));
  $('rain').setAttribute('aria-pressed',String(rain));
}
skyControls();
$('night').onclick=()=>{dark=!dark;skyControls();};
$('rain').onclick=()=>{rain=!rain;skyControls();};
let pivot=null,pivotWalk=0,pickup=null;
function turnHome(){
  pickup=null;returning=true;travelSign=-1;playing=true;pause=0;scent=null;
}
$('goHome').onclick=turnHome;
const parkRoute=routes.find(r=>r.rt.park);
if(game&&parkRoute)import('./park_garden.js').then(({buildGarden})=>{
  garden=buildGarden(T,scene,parkRoute,ground,floorAt,walkSpace,shadowMat.map,W.roads);
}).catch(error=>{
  console.warn('Park details unavailable',error);
  $('night').disabled=$('rain').disabled=true;
});
function loadStreet(){
  if(!parkRoute||street)return;
  street={};
  import('./fetch_camera.js').then(({fetchCamera})=>{
    closeLens=fetchCamera(T);
  }).catch(error=>console.warn('Using the standard park camera',error));
  import('./lake_family.js').then(({lakeFamily})=>{
    lake=lakeFamily(T,scene,W.water.find(w=>w.n==='大湖'),inside);
  }).catch(error=>console.warn('Lake wildlife unavailable',error));
  import('./foot_shadows.js').then(({footShadows})=>{
    updateFeet=footShadows(T,scene,shadowMat.map,dogs);
  }).catch(error=>console.warn('Using body shadows only',error));
  import('./harness_names.js').then(({harnessNames})=>{
    updateNames=harnessNames(T,scene,dogs);
  }).catch(error=>console.warn('Using plain harnesses',error));
  import('./leash_weave.js').then(({leashWeave})=>{
    updateWeave=leashWeave(T,leashes);
  }).catch(error=>console.warn('Using plain leads',error));
  import('./leash_cuffs.js').then(({leashCuffs})=>{
    updateCuffs=leashCuffs(T,scene);
  }).catch(error=>console.warn('Using bare leash handles',error));
  import('./leash_clips.js').then(({leashClips,attachSwivel})=>{
    updateClips=leashClips(T,scene);
    attachClip=attachSwivel;
  }).catch(error=>console.warn('Using direct leash attachments',error));
  import('./neighbour.js').then(({makeNeighbour})=>{
    neighbour=makeNeighbour(T,parkRoute,walkSpace,floorAt);
    if(neighbour)scene.add(neighbour.root);
  }).catch(error=>console.warn('Lane greeting unavailable',error));
  import('./park_street.js').then(({parkStreet,streetSequence,streetLabel})=>{
    const stages=streetSequence(parkRoute.path);
    streetText=d=>streetLabel(stages,d);
    street=parkStreet(T,W,parkRoute,walkSpace,ground,floorAt,painted,streetPrototype);
    street.group.visible=false;scene.add(street.group);
    refreshScents();
  }).catch(error=>console.warn('Neighbourhood detail unavailable',error));
}
function refreshScents(){
  for(const route of routes)route.scents=scentAhead(route.path,
    [...(life?.points??[]),...(route.rt.park?street?.trees??[]:[])]).sort((a,b)=>a.at-b.at);
}
const quality=createQualityGuard(()=>{
  r.setPixelRatio(Math.min(devicePixelRatio,1));
  $('life').title='精簡街景・Reduced detail';
});
let live=params.get('life')!=='0',life=null,scent=null,lastSniff=-Infinity,playBlend=0,stride=0;
const switchLife=()=>{
  $('life').setAttribute('aria-pressed',String(live));
  $('life').textContent=live?'街景動態・開':'街景動態・關';
  ctl.enableDamping=live;ctl.dampingFactor=.13;ctl.rotateSpeed=live?.64:1;
};
switchLife();
$('life').onclick=()=>{live=!live;switchLife();};
$('city').onclick=async()=>{
  const enabled=await audio.toggle();
  $('city').setAttribute('aria-pressed',String(enabled));
  $('city').textContent=enabled?'城市聲・開':'城市聲・關';
};
addEventListener('pagehide',()=>audio.dispose());
import('./stroll_life.js').then(({streetLife})=>{
  life=streetLife(T,scene,W,ground,painted,walkSpace);
  refreshScents();
}).catch(error=>console.warn('Street extras unavailable',error));
const choices=document.createElement('div');
choices.id='outings';
routes.slice(W.routes.length).forEach(({rt,len},i)=>{
  const b=document.createElement('button');b.dataset.r=String(W.routes.length+i);
  b.textContent=rt.name+'  '+Math.round(len)+' m';choices.append(b);
});
$('mini').querySelector('[data-legend]').after(choices);
const buttons=document.querySelectorAll('[data-r]'),modes=['跟隨','第一人稱','瑪吉視角','遠景','莎拉視角'];
const sightLine=new V();
const streetView=createJourneyStreetView({inline:$('reset'),playing:()=>playing,toggle:()=>{playing=!playing;}});
let R=0,done=0,next=0,playing=false,pause=0,phase=0,speed=2,mode=0,snap=true;
let manual=false,followRadius=6.3,travelSign=1,coreYaw=null;
const held=new Map();
function seek(distance){
  closeLens?.reset();if(watchFetch)setFetch(false);
  pivot=null;pivotWalk=0;pickup=null;
  returning=false;gameTime=0;travelSign=1;
  scent=null;lastSniff=-Infinity;playBlend=0;stride=distance;
  done=clamp(distance,0,routes[R].len);pause=phase=0;snap=true;
  next=routes[R].stops.findIndex(s=>s.d>done);
  if(next<0)next=routes[R].stops.length-1;
}
function select(i){
  if(!Number.isInteger(i)||i<0||i>=routes.length||(core&&i===2))return;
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
  if(returning&&done<=0)seek(0);
  else if(done>=routes[R].len&&!(routes[R].rt.meadow&&live))seek(0);
  if(core&&!returning)travelSign=1;
  playing=!playing;
};
$('seek').oninput=e=>seek(seekDistance(Number(e.target.value),routes[R].len));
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
if(params.has('route'))select(clamp(Number(params.get('route'))-1||0,0,routes.length-1)|0);
if(params.has('stop'))seek(routes[R].stops[Number(params.get('stop'))-1]?.d||0);
if(params.has('metres'))seek(clamp(Number(params.get('metres'))||0,0,routes[R].len));
if(!core&&params.has('air'))for(let i=0;i<3;i++)$('cam').click();
let frames=0,last=performance.now(),fps=0,maxCalls=0;
const clock=new T.Clock();
function drawScene(){r.render(scene,cam);}
function loop(){
  const dt=Math.min(.12,clock.getDelta()),rt=routes[R];
  const detailed=!!rt.rt.park&&live&&!quality.reduced;
  if(detailed)loadStreet();
  street?.update?.(detailed,done);
  const before=done;
  const input=core&&held.size?Math.sign([...held.values()].reduce((a,b)=>a+b,0)):0;
  if(input){
    pivot=null;pivotWalk=0;pickup=null;
    returning=false;gameTime=0;playing=false;pause=0;travelSign=input;
    done=outdoor.advanceManual(done,input,dt,rt.len);
    next=rt.stops.findIndex(s=>s.d>done+.001);
    if(next<0)next=rt.stops.length-1;
  }else if(playing){
    if(returning){
      if(pivot&&pivot.elapsed<game.TURN_SECONDS)pivot.elapsed=Math.min(game.TURN_SECONDS,pivot.elapsed+dt);
      else {pivot=null;done=returnStep(done,dt,speed);}
      if(done<=0)playing=false;
    }else if(rt.rt.meadow&&live&&done>=rt.len){
      const pickupAt=7.3;
      if(detailed&&owner.palms&&gameTime<pickupAt&&gameTime+dt>=pickupAt&&garden?.ball.visible){
        pickup={elapsed:gameTime-pickupAt,rest:garden.ball.position.clone().sub(man.position),spin:garden.ball.quaternion.clone()};
      }
      if(pickup){
        pickup.elapsed+=dt;
        gameTime=pickupAt+Math.max(0,pickup.elapsed-PICKUP_TIME);
        if(pickup.elapsed>=PICKUP_TIME+1.9)pickup=null;
      }else gameTime+=dt;
      if(gameTime>=PLAY_SECONDS||!garden){
        if(detailed&&garden&&coreYaw!==null){
          const end=rt.sample(done),back=rt.sample(done-1.6).sub(end);
          const from=dogs.map(({position})=>{
            const x=position.x-end.x,z=position.z-end.z;
            return {x:x*Math.cos(coreYaw)-z*Math.sin(coreYaw),z:z*Math.cos(coreYaw)+x*Math.sin(coreYaw)};
          });
          pivot={elapsed:0,start:coreYaw,bearing:Math.atan2(back.x,back.z),from};
        }
        turnHome();
      }
    }else if(pause>0)pause=Math.max(0,pause-dt);
    else{
      if(core)travelSign=1;
      done=Math.min(rt.len,done+dt*1.3*speed);
      if(done>=rt.len)playing=!!(rt.rt.meadow&&live);
      else if(done>=rt.stops[next].d){
        done=rt.stops[next++].d;pause=2.4;
      }
    }
  }
  const signal=signalStep(live?rt.zones:[],before,done,dogTime);
  const lightPhase=vehiclePhase(dogTime,signal,detailed);
  for(const update of junctionLights)update(lightPhase);
  if(signal.wait){
    done=signal.distance;
    next=Math.max(0,rt.stops.findIndex(s=>s.d>done));pause=0;
  }
  if(live&&!quality.reduced&&playing&&done>before&&before-lastSniff>24&&!signal.heel){
    const hit=rt.scents?.find(q=>q.at>=before&&q.at<done);
    if(hit){done=lastSniff=hit.at;scent=hit;pause=2.6;}
  }
  if(!pause||!live)scent=null;
  const moving=done!==before;
  if(moving)stride+=Math.abs(done-before);
  const playingDogs=live&&rt.rt.park&&done>=rt.len&&!returning;
  let beat=playingDogs&&rt.rt.meadow&&garden?parkBeat(gameTime):null;
  if(beat&&pickup)beat=pickupBeat(beat,pickup.elapsed,pickup.rest,pickup.spin);
  playBlend+=((playingDogs?1:0)-playBlend)*(1-Math.exp(-dt*2));
  phase=moving?phase+Math.abs(done-before)*5:phase*Math.exp(-dt*14);
  const p=rt.sample(done);
  let dir;
  const turn=pivot&&game.homePivot(pivot.start,pivot.bearing,pivot.elapsed);
  if(turn){
    coreYaw=turn.yaw;pivotWalk=turn.walk;
    dir=new V(Math.sin(coreYaw),0,Math.cos(coreYaw));
  }else if(core||live){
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
  if(neighbour)neighbour.root.visible=detailed;
  const friend=detailed?neighbour?.update(p,dt):null;
  audio.update({playing:true,moving,walkDistance:done*100,type:'outdoor-route',
    neighbourhood:detailed,friend:!!friend,sniff:!!scent,park:rt.len-done<240,
    scooter:life?.scooterGap??Infinity});
  reportProgress(performance.now(),{
    routeIndex:R,distance:done,total:rt.len,x:p.x,z:p.z,elevation:p.y
  });
  rt.updateChunks(done,mode===3);
  const firstFetch=mode===1&&detailed&&!!beat;
  const firstStop=mode===1&&detailed&&!!scent;
  const firstCurb=mode===1&&detailed&&expressive&&!beat&&!scent;
  const showHands=firstFetch||firstStop||(firstCurb&&signal.heel>0);
  const ownerHands=owner.update({position:p,direction:dir,pavement,heel:detailed?signal.heel:0,snap,beat:detailed?beat:null,walking:moving||!!turn&&playing,visible:mode!==1||showHands,dt,walkDistance:(stride+pivotWalk)*100,playback:turn?1:speed});
  if(showHands&&!armsView&&owner.palms)armsView=fetchArms(T,man);
  if(showHands&&!armsView)man.visible=false;
  dogTime+=dt;
  const sign=core||returning?travelSign:1,reverse=sign!==dogSign;
  dogSign=sign;
  const placements=[],previous=rt.sample(before);
  let sitting=0;
  dogs.forEach((dog,k)=>{
    let placement;
    if(live){
      const q=turn?game.pivotDog(p,pivot.from[k],dir,k,turn.t):beat?parkDog(p,k,beat,detailed):formation(p,dir,k,playingDogs?dogTime:stride,signal.heel,playBlend,scent);
      const blend=snap?1:1-Math.exp(-dt*7);
      if(!turn&&!snap&&dog.visible){
        q.x+=(dog.position.x+(p.x-previous.x)-q.x)*(1-blend);
        q.z+=(dog.position.z+(p.z-previous.z)-q.z)*(1-blend);
      }
      if(detailed&&!beat&&!turn)placement=guideWalkDog(q,p,dir,rt.sample,done,sign,walkSpace,placements[0]);
      else if(Math.hypot(q.x-p.x,q.z-p.z)>.38&&walkSpace.safe(q.x,q.z)&&
        (beat||turn||walkSpace.limitToPath(q.x,q.z,p.x,p.z))&&walkSpace.clearLine(p.x,p.z,q.x,q.z)&&
        (!placements[0]||Math.hypot(q.x-placements[0].x,q.z-placements[0].z)>.48))placement=q;
    }
    placement??=placeWalkDog({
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
    const vx=x-dog.position.x,vz=z-dog.position.z;
    const pace=snap?0:Math.hypot(vx,vz)/Math.max(dt,.001);
    dog.userData.walkPhase=snap?0:(dog.userData.walkPhase||0)+Math.min(.4,pace*dt)*8;
    const stepping=live?pace>.085:moving;
    dog.position.set(x,beat?game.playFloor(x,z,p.x,floorAt,ground):floorAt(x,z),z);
    const yaw=stepping&&live&&!beat?Math.atan2(-vz,vx):Math.atan2(-dz,dx);
    dog.rotation.y=snap||(!live&&reverse)||dog.userData.yaw===undefined?yaw:
      outdoor.approachAngle(dog.userData.yaw,yaw,dt);
    dog.userData.yaw=dog.rotation.y;
    const sniff=beat?beat.round===k&&(beat.sniff||beat.collect):!stepping&&!signal.heel&&(scent?scent.dog===k:pause>0||Math.sin(dogTime*.72+k*2)> .65);
    const investigating=sniff&&scent?.dog===k;
    const target=investigating?scent:(!signal.heel&&friend)||p;
    const waiting=detailed&&signal.wait&&!moving&&!stepping&&!snap;
    if(!waiting)dog.userData.curbStart=undefined;
    else dog.userData.curbStart??=signal.clock;
    const seated=waiting?curbPose(k,signal.clock-dog.userData.curbStart,signal.clock):undefined;
    if(seated)sitting|=1<<k;
    const reaction=expressive&&seated?curbExpression(k,signal.clock-dog.userData.curbStart,seated.weight):null;
    if(game&&(beat||reaction||dog.userData.fetchJaw)){
      const amount=beat?.round===k?beat.jaw:reaction?.jaw||0;
      game.prepareBite(dog.getObjectByName('head'),amount);
      dog.userData.fetchJaw=amount;
    }
    dog.rotation.set(0,dog.rotation.y,0);
    dog.userData.update(dt,{
      state:seated?'sit':snap?'stand':stepping?(playingDogs?'chase':'walk'):investigating?'sniff':sniff?'eat':'idle',
      standImmediate:snap,
      speed:stepping?Math.min(400,pace*100):0,
      phase:(live?dog.userData.walkPhase:phase*1.6)+k*1.9,
      reply:beat&&detailed?game.fetchReply(k,beat):seated,
      ...streetAttention(dog.position,target,investigating,target===friend)
    });
    pawSlope(dog,pavement,detailed?signal.heel:0,dt,snap);
    dog.position.y-=dog.userData.pawPlane.drop;
    replies[k](p,dir,expressive?seated?.weight:0,dt,snap,reaction);
    dog.visible=!(mode===2&&k===0||mode===4&&k===1);
  });
  const nearLake=!!lake&&detailed&&rt.rt.meadow&&rt.len-done<80;
  lake?.update(nearLake,dt,dark,rain);
  lakeButton.hidden=!(nearLake&&mode===0&&!returning&&rt.len-done<25);
  lilyButton.hidden=lakeButton.hidden||!lake?.hasLilies;
  if(watchLake&&(lakeButton.hidden||manual))setLake(false);
  closeButton.hidden=!(closeLens&&detailed&&beat&&mode===0&&dogs.every(d=>d.visible));
  if(watchFetch&&(closeButton.hidden||manual))setFetch(false);
  garden?.update({palm:owner.ballHand,enabled:live&&rt.rt.meadow,p,dt,beat,dogs,dark,rain,reduced:quality.reduced});
  const curb=sitting?curbLook(signal.clock,dogs[sitting&1?0:1].userData.curbStart,sitting):null;
  owner.watchFetch(detailed?beat:null,dogs,garden?.ball,dt,curb);
  $('goHome').hidden=!rt.rt.meadow||returning||done<=0;
  if(ownerHands) { hands[0].copy(ownerHands[0]); hands[1].copy(ownerHands[1]); }
  dogs.forEach((dog,k)=>{
    if(!placements[k])return;
    dog.updateMatrixWorld(true);
    const tip=worldDogTip(T,dog,dogItems[k]);
    if(tip){
      tips[k].copy(tip);
      if(detailed)attachClip?.(dog,tips[k]);
    }
  });
  updateCuffs?.(detailed&&ownerHands&&placements.every(Boolean)?owner.palms:null,hands,tips,owner.transfer,dir);
  if(ownerHands&&placements.every(Boolean)){
    if(detailed)updateClips?.aim(hands,tips,dt);
    leashSystem.update({hands,tips,dt,body:live?p:null,taut:tips.map((tip,i)=>scent?.dog===i||tip.distanceTo(p)>1.2)});
    placements.forEach((q,k)=>{
      if(!walkSpace.clearLine(p.x,p.z,q.x,q.z))leashes[k].visible=false;
    });
    // The selected dog's own leash can cross its lens.
    if(mode===2)leashes[0].visible=false;
    if(mode===4)leashes[1].visible=false;
  }else leashSystem.hide();
  const dusk=garden?.dusk??0;
  updateNames?.(detailed,dusk);
  updateWeave?.(detailed,dusk);
  const stone=detailed&&rt.rt.meadow&&rt.len-done<24?garden?.paving:null;
  if(stone&&rain&&updateTracks===undefined){
    updateTracks=null;
    import('./rain_tracks.js').then(({rainTracks})=>{
      updateTracks=rainTracks(T,scene);
    }).catch(error=>console.warn('Using unmarked paving',error));
  }
  updateFeet?.(detailed,owner,dir,updateTracks?.(stone,rain,dt,snap),firstCurb);
  updateClips?.(detailed?leashes:null,dogs,tips);
  [man,...dogs].forEach((actor,i)=>{
    shadows[i].visible=actor.visible&&(i!==0||!firstCurb);
    shadows[i].position.copy(actor.position);shadows[i].position.y+=.034;
    if(i){shadows[i].quaternion.copy(actor.quaternion);shadows[i].rotateY(Math.PI/2);}
    else{
      const slope=owner.feet?.[0].userData.shoePlane;
      shadowNormal.set(-(slope?.x||0),1,-(slope?.z||0)).normalize();
      shadows[i].quaternion.setFromUnitVectors(shadowUp,shadowNormal);
      shadows[i].rotateY(actor.rotation.y);
    }
  });
  if(mode===0){
    const aim=p.clone().addScaledVector(dir,.4);aim.y+=.9;
    if(snap){
      followRadius=detailed?4.4:6.3;
      cam.position.copy(p).addScaledVector(dir,detailed?-3.75:-5.6);cam.position.y+=detailed?2.46:2.8;
    }else{
      cam.position.add(aim.clone().sub(ctl.target));
      if((moving||beat||returning&&done>0)&&!manual){
        const radius=followRadius+(beat?2.8*playBlend:0);
        const want=aim.clone().addScaledVector(dir,-radius*.943);
        want.y+=radius*(.333+.15*playBlend);
        if(returning){
          // Orbit around the walker on a U-turn instead of cutting through the torso.
          const cx=cam.position.x-aim.x,cz=cam.position.z-aim.z;
          const theta=outdoor.approachAngle(Math.atan2(cx,cz),Math.atan2(-dir.x,-dir.z),dt*.6);
          const radiusNow=Math.hypot(cx,cz),f=1-Math.exp(-dt*4);
          const distance=radiusNow+(radius*.943-radiusNow)*f;
          cam.position.set(aim.x+Math.sin(theta)*distance,cam.position.y+(want.y-cam.position.y)*f,aim.z+Math.cos(theta)*distance);
        }else cam.position.lerp(want,1-Math.exp(-dt*4));
      }
    }
    // Keep the view above rising ground behind the walker on descents.
    for(const fraction of [.4,.7,1]){
      const test=aim.clone().lerp(cam.position,fraction);
      const clearance=ground(test.x,test.z)+.65-test.y;
      if(clearance>0)cam.position.y+=clearance/fraction;
    }
    if(detailed&&!manual&&rt.zones.some(c=>done>c.at-18&&done<c.end+18)){
      const minY=lensFloor(cam.position,p,(x,z)=>Math.max(ground(x,z)+.13,pavement(x,z)));
      const edge=rt.zones.find(c=>done>c.at-18&&done<c.end+18);
      const w=clamp(1-Math.max(edge.at-done,done-edge.end,0)/14,0,1);
      cam.position.y=Math.max(cam.position.y,minY+1.25*w*w);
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
  eyes(cam,p,firstFetch?beat:null,garden?.ball,dt,snap||mode!==1);
  glance(cam,mode===1&&detailed&&!beat,firstStop?dogs[scent.dog]:null,pause,dt,snap);
  checkDogs(cam,firstCurb,dir,curb,dt,snap);
  followFocus(live&&mode===0?ctl.target:null);
  if(live&&mode===0&&!quality.reduced)life?.focusDogs(dogs);
  life?.update(live&&!quality.reduced,p,dt,[p,...dogs.map(d=>d.position)].map(q=>[q.x,q.z]),signal,rt);
  if(moving)quality.sample(performance.now());
  else quality.interrupt();
  snap=false;
  cam.updateMatrixWorld();
  cam.getWorldDirection(sightLine);
  const overhead=Math.hypot(sightLine.x,sightLine.z)<.01;
  streetView.update(W,p.x,p.z,overhead?dir.x:sightLine.x,overhead?dir.z:sightLine.z);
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
  const peakNote=core&&R===0&&outdoor.nearSummit(rt.stops,done)?
    '\n山頂標高 '+outdoor.summit.elevation.toFixed(1)+' 公尺（地形模型約 '+
    ground(...outdoor.project(outdoor.summit.lat,outdoor.summit.lon,W.origin)).toFixed(1)+' 公尺）':'';
  // Show the hike source's published distance in core mode. Movement and
  // chunking use the sidewalk-adjusted polyline length.
  const displayTotal=core&&R<2?outdoor.hikeDistances[R]:rt.len;
  const displayDone=core&&R<2?done/rt.len*displayTotal:done;
  const text=(detailed&&streetText&&!returning?streetText(done)+'\n':'')+rt.rt.name.replace(/^路徑/,'路線')+'　'+(displayDone/1000).toFixed(2)+' / '+(displayTotal/1000).toFixed(2)+(R>=3?' km・':' 公里　')+'海拔 '+Math.round(p.y)+' 公尺\n'+
    (returning?(done<=0?'已回家・Home':turn?'轉身回家・Turning home':(signal.wait?'紅燈等候・Wait ':'回家・Home ')+Math.ceil(done)+' m'):
    beat?(beat.round?'莎拉 ':'瑪吉 ')+beat.label:done>=rt.len?(rt.rt.park?(playingDogs?'抵達公園・Play time!':'抵達公園・Arrived'):'已回家・Home'):
    (signal.heel?(signal.green?'🟢 隨行・Heel ':'🔴 等候・Wait '):pause?'聞聞・Sniff ':'')+'下一站 '+stop.name+'　'+Math.ceil(stop.d-done)+' m')+peakNote;
  if($('info').textContent!==text)$('info').textContent=text;
  const playText=playing?'Ⅱ 暫停':returning?(done<=0?'再走一次':'繼續回家'):beat?'▶ 公園玩球':done>=rt.len?'再走一次':'▶ 出發';
  if($('play').textContent!==playText)$('play').textContent=playText;
  if(core){
    const link=$('outdoor-return'),complete=rt.rt.meadow?returning&&done<=0:done>=rt.len;
    if(link.classList.contains('complete')!==complete){
      link.classList.toggle('complete',complete);
      link.textContent=complete?'完成散步・返回大樓':'返回大樓';
    }
  }
  const seekValue=seekPosition(done,rt.len);
  if($('seek').value!==String(seekValue)){
    $('seek').value=seekValue;
  }
  const progress=seekPercent(seekValue)+'%';
  const seekControl=$('seek-control');
  if(seekControl.dataset.progress!==progress){
    seekControl.dataset.progress=progress;
    seekControl.style.setProperty('--seek-progress',progress);
    $('seek').setAttribute('aria-valuetext',Math.round(seekPercent(seekValue))+'%');
  }
  updateTrailMap({routeIndex:R,distance:done,total:rt.len,x:p.x,z:p.z,elevation:p.y});
  updateSpatialVisibility(roadMeshes,cam,scene.fog.far);
  const drawParty=()=>closeLens?closeLens.frame(cam,watchFetch,beat,dogs,dt,drawScene):drawScene();
  if(showHands&&armsView)armsView(true,drawParty,firstCurb);
  else if(lake)lake.frame(cam,watchLake,dt,drawParty);
  else drawParty();
  frames++;maxCalls=Math.max(maxCalls,r.info.render.calls);
  const now=performance.now();
  if(!stats.hidden&&!stats.textContent)stats.textContent=r.info.render.calls+' 次繪製';
  if(now-last>=1000){
    fps=Math.round(frames*1000/(now-last));last=now;frames=0;
    if(!stats.hidden)stats.textContent=r.info.render.calls+' 次繪製・峰值 '+maxCalls+'・'+fps+' 幀／秒';
  }
  requestAnimationFrame(loop);
}
window.__walk={scene,cam,routes,renderer:r,select,seek,man,dogs,leashes,get fps(){return fps}};
addEventListener('resize',()=>{
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();r.setSize(innerWidth,innerHeight);
});
loop();
