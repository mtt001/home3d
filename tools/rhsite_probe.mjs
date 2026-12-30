// One local Node fixture per invocation. Set HOME3D_THREE_MODULE to the
// production Three build. No browser, snapshots, network or frame uploads.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {load} from './motion_fixture.mjs';
import {makePose,movePose,STRETCH} from '../docs/avatar_exercise.js';
const real=process.argv[2]==='real';
globalThis.location={search:real?'?figure=real':''};
globalThis.window={};globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
const {avatar:a,THREE:T,bone}=await load();
const root=a.root,m=root.getObjectByName('outfit-baked'),g=m.geometry;
assert.equal(m.userData.figure==='real',real);
const part=n=>m.userData.parts.find(p=>p.name==='outfit-'+n);
const shirt=part('smooth-shirt-torso').vertexStart;
const arms=['l','r'].map(s=>part('continuous-sleeve-'+s).vertexStart);
const legs=['l','r'].map(s=>part('continuous-trouser-'+s).vertexStart);
const V=()=>new T.Vector3(),v=V(),torso=bone('torso'),frame=new T.Matrix4();
const sample=i=>m.getVertexPosition(i,v).applyMatrix4(frame);
const runs=[],joints=['head','lowerarml','lowerarmr','palml','palmr','lowerlegl','lowerlegr'].map(bone);
const pose=makePose(),reach=STRETCH.find(o=>o.id==='reach');
const pet=t=>({play:{phase:'pet',weight:Math.min(t/.9,1),age:t,bend:Math.min(t/.9,1),hand:1,
  target:new T.Vector3(17,34,-50),normal:new T.Vector3(0,1,0),reaches:[]},dogs:[{x:17,y:-50,id:'a'}]});
const sit={seated:true};
const cases=[
  ['walk',3,t=>({walking:true,freeWalk:true,walkDistance:72*t,z:-72*t})],
  ['sit',2,()=>sit],['rise',2,()=>({}),sit],
  ['reach',6,t=>({exercise:{pose:movePose(pose,reach,t)}})],
  ['crouch',2,t=>({crouched:t<1.3})],['kneel',2,pet],
  ['lie',6,t=>({seated:true,life:{id:'sleep',weight:1,t}}),sit]
];
const update=(arg,time,dt)=>{a.update({x:0,z:0,yaw:0,visible:true,dt,time,...arg});root.updateMatrixWorld(true)};
const reset=(pre={},fps=30)=>{
  a.hide();a.setGear({cap:false,pack:false,shoes:true});a.setOutfit('day');
  for(let i=0;i<fps*2;i++)update(pre,(i+1)/fps,1/fps);
};
reset({freeWalk:true});
const camera=new T.PerspectiveCamera(25,2/3,1,1800);
camera.position.set(245,118,-410);camera.updateMatrixWorld();
const head=root.getObjectByName('owner-v7-r5');head.onBeforeRender(null,null,camera);
let total=0,draws=0,body=0;
root.traverseVisible(o=>{
  if(!o.isMesh||!o.material.visible)return;
  const g=o.geometry,n=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3;
  total+=n;draws++;if(o!==head)body+=n;
});
assert.ok(total<=35094&&body<=27000&&draws<=6);
function outline(){
  const p=part('smooth-shirt-torso'),ix=g.index.array,points=[];
  for(let i=0;i<p.vertexCount;i++)points.push(m.getVertexPosition(shirt+i,V()).applyMatrix4(m.matrixWorld));
  return [121,107,86].flatMap(h=>{
    const row=[];
    for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3)for(let k=0;k<3;k++){
      const a=points[ix[i+k]-shirt],b=points[ix[i+(k+1)%3]-shirt];
      if(!a||!b)continue;
      if((a.y>h)!==(b.y>h))row.push(a.clone().lerp(b,(h-a.y)/(b.y-a.y)));
    }
    return [0,Math.PI/4,Math.PI/2].map(t=>{
      const xs=row.map(p=>p.x*Math.cos(t)-p.z*Math.sin(t));
      return Math.max(...xs)-Math.min(...xs);
    });
  });
}
const widths=outline();
const hem=Array.from({length:25*6},(_,i)=>shirt+Math.floor(i/6)*21+1+i%6);
const sleeves=arms.flatMap(first=>Array.from({length:21*18},(_,i)=>first+i));
const ids=[...hem,...sleeves],last=ids.map(V);



// Measure actual separation across each sewn edge, not height along
// world Y, which changes sign when the wearer lies down.
// No full skin is rendered under the garment. Check the surface that
// actually remains at the wrist side of the cuff separately from the
// measured arm/torso intersection (an inward, inter-limb contact).
root.traverse(o=>{if(o.material?.name==='Skin')assert.equal(o.material.visible,false)});
const seams=[];
const index=g.index.array;
function join(u,v){
  for(let i=0;i<index.length;i+=3){
    const x=index[i],y=index[i+1],z=index[i+2];
    if((x===u||y===u||z===u)&&(x===v||y===v||z===v))return true;
  }
  return false;
}
for(const arm of arms)for(let j=0;j<18;j++){
  const u=arm+19*18+j;
  assert.ok(join(u,u+18)&&join(u,arm+19*18+(j+1)%18));
  assert.ok(join(u+18,arm+20*18+(j+1)%18));
}
for(let j=0;j<=24;j++){
  const belt=j<=12?legs[0]+(24-j)%18:legs[1]+27-j;
  if(real)assert.ok(join(shirt+21*j+1,belt));
}
seams.push([legs[0]+6,legs[1]+3],[legs[0]+12,legs[1]+15],[shirt+1,shirt+505]);
const seamPoint=V();
// Check exposed forearm skin against the shirt, in torso space. Slice
// the actual skinned panel along its meridians at the sample height.
// Interpolate the front/back envelope across the section at sample X.
const columns=Array.from({length:24},()=>Array.from({length:12},V));
function intrusion(){
  let worst=0,minX=Infinity,maxX=-Infinity;
  for(let j=0;j<24;j++)for(let k=0;k<12;k++){
    const p=columns[j][k].copy(sample(shirt+j*21+k+2));
    minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
  }
  const point=V();
  for(const arm of arms)for(let k=20*18;k<26*18;k++){
    point.copy(sample(arm+k));
    const {x,y,z}=point;
    if(x<minX||x>maxX)continue;
    let n=0,depth=Infinity,x0,z0;
    for(let j=0;j<=24;j++){
      const col=columns[j%24];
      for(let r=1;r<12;r++){
        const a=col[r-1],b=col[r];
        if((a.y>y)===(b.y>y))continue;
        const f=(y-a.y)/(b.y-a.y),u=a.x+f*(b.x-a.x),w=a.z+f*(b.z-a.z);
        if(j&&x0!==undefined){
          if((x0>x)!==(u>x)&&z<z0+(w-z0)*(x-x0)/(u-x0))n++;
          const dx=u-x0,dz=w-z0;
          const t=Math.min(1,Math.max(0,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1)));
          depth=Math.min(depth,(x-x0-dx*t)**2+(z-z0-dz*t)**2);
        }
        x0=u;z0=w;break;
      }
      if(y<col[0].y||y>col[11].y){depth=0;break}
    }
    if(n%2&&Number.isFinite(depth))worst=Math.max(worst,Math.sqrt(depth)*scale);
  }
  return worst;
}
const scale=new T.Vector3().setFromMatrixScale(torso.matrixWorld).y;
function run([name,seconds,args,pre,setup],fps){
  reset(pre,fps);setup?.(a);
  let armInside=0,jump=0,edge=0,cuff=0,where='',gap=0,span=0,sum=0;
  const times=[];
  for(let i=0;i<=seconds*fps;i++){
    const t=i/fps,arg=args(t,a),start=performance.now();
    update(arg,t,1/fps);
    times.push(performance.now()-start);
    frame.copy(torso.matrixWorld).invert().multiply(m.matrixWorld);
    for(let j=0;j<ids.length;j++){
      const point=sample(ids[j]),d=i?point.distanceTo(last[j])*scale:0;
      if(d>jump){jump=d;where=[t,ids[j]]}
      if(j<hem.length)edge=Math.max(edge,d);else cuff=Math.max(cuff,d);
      last[j].copy(point);
    }
    armInside=Math.max(armInside,intrusion());
    for(const [l,r] of seams){
      seamPoint.copy(sample(l));gap=Math.max(gap,seamPoint.distanceTo(sample(r))*scale);
    }
    for(const j of joints){
      const e=j.matrixWorld.elements;
      sum+=e[12]+e[13]*.7+e[14]*.4;
    }
    span=Math.max(span,Math.abs(v.y));
  }
  times.sort((a,b)=>a-b);
  assert.ok(Number.isFinite(sum+jump+gap+span+armInside));
  runs.push({name,fps,jump,edge,cuff,where,gap,armInside,sum,p95:times[Math.floor(times.length*.95)],look:a.outfit});
}
if(process.argv[4]){
  const {extra}=await import('./rhsite_activities.mjs');
  for(const entry of extra({T,pet,sit,pose}))run(entry,30);
}else for(const fps of [10,30,60])for(const entry of cases)run(entry,fps);
writeFileSync(process.argv[3],JSON.stringify({body,total,draws,widths,runs},null,2));
