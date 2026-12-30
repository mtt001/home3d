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
// Identify the top open edges in the two exported meshes. They must
// stay behind the sleeve and waistband throughout flexion.
const fore=root.getObjectByName('real-forearms'),pants=root.getObjectByName('real-trousers');
const inv=new T.Matrix4(),toFore=new T.Matrix4(),toLeg=new T.Matrix4();
const forePos=fore?.geometry.attributes.position,foreIds=[[],[]],beltIds=[];
if(real){
  const ix=fore.geometry.index.array,edges=new Map();
  for(let i=0;i<ix.length;i+=3)for(let j=0;j<3;j++){
    const a=ix[i+j],b=ix[i+(j+1)%3],key=Math.min(a,b)*65536+Math.max(a,b);
    if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
  }
  for(const i of new Set([...edges.values()].flat()))if(forePos.getY(i)>100)
    foreIds[forePos.getX(i)<0?0:1].push(i);
  for(let i=0;i<32;i++)beltIds.push(pants.geometry.index.getX(i*6));
  assert.ok(foreIds.every(ids=>ids.length>=35));
}
const lip=V(),direction=V(),seat=V(),axis=V(),q=V();
// Project the covered elbow onto each of the four short sleeve segments.
// Compare to the actual 18-sided section in that direction (not its average
// radius). A negative margin indicates skin outside the corresponding edge.
const tubes=Array.from({length:7},()=>Array.from({length:18},V)),centres=tubes.map(V);
const skinPoints=[[],[]];
if(real)for(let k=0;k<forePos.count;k++){
  if(forePos.getY(k)>107.9)skinPoints[forePos.getX(k)<0?0:1].push(k);
}
const u=V(),rad=V(),tangent=V(),offset=V(),edge=V();
function protrusion(base,side){
  for(let i=0;i<7;i++){
    centres[i].setScalar(0);
    for(let j=0;j<18;j++)centres[i].add(tubes[i][j].copy(sample(base+(14+i)*18+j)));
    centres[i].divideScalar(18);
  }
  let worst=0;
  for(const k of skinPoints[side]){
    fore.getVertexPosition(k,q).applyMatrix4(toFore);
    let best=Infinity,seg=0,mix=0;
    for(let i=0;i<6;i++){
      u.subVectors(centres[i+1],centres[i]);
      const t=Math.max(0,Math.min(1,offset.subVectors(q,centres[i]).dot(u)/u.lengthSq()));
      const ds=offset.addScaledVector(u,-t).lengthSq();
      if(ds<best){best=ds;seg=i;mix=t}
    }
    const i=seg;
    if(i===5&&mix===1)continue;
    u.subVectors(centres[i+1],centres[i]).normalize();
    offset.lerpVectors(centres[i],centres[i+1],mix);
    rad.subVectors(q,offset);
    tangent.crossVectors(u,rad).normalize();
    const length=rad.length();rad.normalize();
    let r=0,prev,px;
    for(let j=0;j<=18;j++){
      edge.lerpVectors(tubes[i][j%18],tubes[i+1][j%18],mix).sub(offset);
      const z=edge.dot(tangent),x=edge.dot(rad);
      if(j&&(z>0)!==(prev>0))r=Math.max(r,x-z*(px-x)/(prev-z));
      prev=z;px=x;
    }
    worst=Math.max(worst,(length-r)*scale);
  }
  return worst;
}
function checkEdges(){
  inv.copy(torso.matrixWorld).invert();
  toFore.multiplyMatrices(inv,fore.matrixWorld);
  toLeg.multiplyMatrices(inv,pants.matrixWorld);
  let cuffMargin=Infinity,beltMargin=Infinity,poke=0;
  for(let side=0;side<2;side++){
    const base=arms[side];
    if(!fore.visible)continue;
    // On a T-shirt rows 15–20 are exposed upper arm, not cloth.
    if(a.outfit!=='home'&&a.outfit!=='sport')poke=Math.max(poke,protrusion(base,side));
    lip.setScalar(0);direction.setScalar(0);
    for(let j=0;j<18;j++){
      lip.add(sample(base+20*18+j));
      direction.add(sample(base+16*18+j));
    }
    lip.divideScalar(18);direction.divideScalar(18).sub(lip).normalize();
    for(const i of foreIds[side]){
      fore.getVertexPosition(i,q).applyMatrix4(toFore).sub(lip);
      cuffMargin=Math.min(cuffMargin,q.dot(direction)*scale);
    }
  }
  // Pair each of the 32 points of the hidden top edge with the nearest
  // azimuth on the opening. Compare in shirt space, not world height.
  seat.setScalar(0);
  const ring=columns.map((col,j)=>col[0].copy(sample(shirt+21*j+2)));
  for(const pt of ring)seat.add(pt);
  seat.divideScalar(24);
  for(const i of beltIds){
    pants.getVertexPosition(i,q).applyMatrix4(toLeg);
    axis.subVectors(q,seat);axis.y=0;axis.normalize();
    let best=-Infinity;
    for(const h of ring){
      const f=direction.subVectors(h,seat);f.y=0;f.normalize();
      if(f.dot(axis)>best){best=f.dot(axis);lip.copy(h)}
    }
    beltMargin=Math.min(beltMargin,(q.y-lip.y)*scale);
  }
  return [cuffMargin,beltMargin,poke];
}
seams.push([shirt+1,shirt+505]);
const split=[],returns=new Set();
if(real){
  const pos=pants.geometry.attributes.position,seen=new Map();
  for(let i=0;i<pos.count;i++){
    const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].join(',');
    if(seen.has(key))split.push([seen.get(key),i]);
    else seen.set(key,i);
  }
  assert.equal(pos.count-split.length,791);
  // A turned shorts edge bridges the old UV split with real triangles.
  // Only the pairs linked by that return can be separate in this look.
  const ix=pants.geometry.index;
  for(let i=ix.count;i<ix.array.length;i+=6){
    const k=ix.getX(i);
    returns.add([pos.getX(k),pos.getY(k),pos.getZ(k)].join(','));
  }
  for(const pair of split){
    const k=pair[0];
    pair.push(returns.has([pos.getX(k),pos.getY(k),pos.getZ(k)].join(','))&&
      pants.geometry.attributes.uv1.getY(k)===pants.geometry.attributes.uv1.getY(pair[1]));
  }
}else seams.push([legs[0]+6,legs[1]+3],[legs[0]+12,legs[1]+15]);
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
  for(let k=0;k<(real&&fore.visible?forePos.count:216);k++){
    if(real&&fore.visible)fore.getVertexPosition(k,point).applyMatrix4(toFore);
    else point.copy(sample(arms[Math.floor(k/108)]+20*18+k%108));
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
const activities=process.argv[4];
function run([name,seconds,args,pre,setup,after],fps){
  const changing=name.startsWith('change/');
  // Exercise the production cooldown against simulated playback time.
  const now=performance.now;
  let clock=performance.now();
  if(changing)performance.now=()=>clock;
  reset(pre,fps);const cleanup=setup?.(a);
  if(activities)console.log(name,a.outfit,seconds);
  let armInside=0,jump=0,edge=0,cuff=0,where='',gap=0,span=0,sum=0;
  let poke=0,cuffOverlap=Infinity,waistOverlap=Infinity;
  const times=[];
  for(let i=0;i<=seconds*fps;i++){
    if(changing)clock+=1000/fps;
    const t=i/fps,arg=args(t,a),start=now.call(performance);
    update(arg,t,1/fps);after?.();
    times.push(now.call(performance)-start);
    frame.copy(torso.matrixWorld).invert().multiply(m.matrixWorld);
    for(let j=0;j<ids.length;j++){
      const point=sample(ids[j]),d=i?point.distanceTo(last[j])*scale:0;
      if(d>jump){jump=d;where=[t,ids[j]]}
      if(j<hem.length)edge=Math.max(edge,d);else cuff=Math.max(cuff,d);
      last[j].copy(point);
    }
    if(real){
      const [cu,wa,depth]=checkEdges();poke=Math.max(poke,depth);
      cuffOverlap=Math.min(cuffOverlap,cu);waistOverlap=Math.min(waistOverlap,wa);
      gap=Math.max(gap,-cu,-wa);
    }
    armInside=Math.max(armInside,intrusion());
    for(const [l,r] of seams){
      seamPoint.copy(sample(l));gap=Math.max(gap,seamPoint.distanceTo(sample(r))*scale);
    }
    for(const [l,r,turn] of split){
      if(turn&&a.outfit==='home')continue;
      pants.getVertexPosition(l,seamPoint).applyMatrix4(toLeg);
      pants.getVertexPosition(r,q).applyMatrix4(toLeg);
      gap=Math.max(gap,seamPoint.distanceTo(q)*scale);
    }
    for(const j of joints){
      const e=j.matrixWorld.elements;
      sum+=e[12]+e[13]*.7+e[14]*.4;
    }
    span=Math.max(span,Math.abs(v.y));
  }
  times.sort((a,b)=>a-b);
  assert.ok(Number.isFinite(sum+jump+gap+span+armInside));
  if(real){
    assert.ok(poke<=.3,name+' elbow beyond fabric: '+poke);
    assert.ok(gap<1e-4,name+' seam separation: '+gap);
    if(fps===30&&(!activities||name.startsWith("look/")))assert.ok(jump<=6,name+' single frame: '+jump);
  }
  if(changing){
    performance.now=now;
    assert.equal(a.outfit,name.slice(7));
  }
  cleanup?.();
  runs.push({name,fps,poke,cuffOverlap,waistOverlap,jump,edge,cuff,where,gap,armInside,sum,p95:times[Math.floor(times.length*.95)],look:a.outfit});
}
if(activities){
  const {extra}=await import('./rhsite_activities.mjs');
  const first=/^(auto\/(tv|read|pad|coffee|brew|wash|cook|vacuum|sleep|bed|towel)|sport\/(pushup|plank|squat|lunge|jog|yoFloor)|pet|both leads|hike|rain|carry\/.*|sofa)$/;
  for(const entry of extra({T,pet,sit,pose})){
    if(activities==='first'&&!first.test(entry[0]))continue;
    if(activities==='rest'&&first.test(entry[0]))continue;
    run(entry,30);
  }
}else for(const fps of [10,30,60])for(const entry of cases)run(entry,fps);
writeFileSync(process.argv[3],JSON.stringify({body,total,draws,widths,runs},null,2));
