import {SOLIDS} from './journey_view.js';
// Fade whole furniture pieces only while they obstruct the walking party. 1F building walls (rooms,
// 管理室, lobby north wall, lift shaft) fade per instance to ~25% while a registered solid box is
// between the camera and the owner; the stairwell walls keep their own fade (core setStairFade).
const WALL_ALPHA=.25;
export const FADE_SOLID=/^(1F room|lobby north|shaft)/;
// Slab test of the camera->target segment (skipping the first `near` and last `tail` cm) against a box.
export const WALL_MARGIN=8,HEAD_LIFT=65;
export function segmentHitsBox(a,b,box,near=2,tail=22,margin=WALL_MARGIN){
  const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],len=Math.hypot(...d);
  if(len<35)return false;
  let t0=near/len,t1=Math.max(t0,(len-tail)/len);
  for(let i=0;i<3;i++){
    const lo=box.lo[i]-margin,hi=box.hi[i]+margin;
    if(Math.abs(d[i])<1e-9){if(a[i]<lo||a[i]>hi)return false;continue;}
    let p=(lo-a[i])/d[i],q=(hi-a[i])/d[i];if(p>q)[p,q]=[q,p];
    t0=Math.max(t0,p);t1=Math.min(t1,q);if(t0>t1)return false;
  }
  return true;
}
// Pure: indices of the wall solids that block the sight line to any target (plan or scene frame alike).
export function blockingWalls(origin,targets,solids=SOLIDS,offset=[0,0,0]){
  const out=[];
  solids.forEach((s,i)=>{
    if(!FADE_SOLID.test(s.name))return;
    const box={lo:s.lo.map((v,k)=>v-offset[k]),hi:s.hi.map((v,k)=>v-offset[k])};
    if(targets.some(t=>segmentHitsBox(origin,t,box)))out.push(i);
  });
  return out;
}
export function createJourneyOcclusion(T){
  const ray=new T.Raycaster(),direction=new T.Vector3(),origin=new T.Vector3();
  const cache=new Map(),active=new Set();
  let last=-Infinity,groupsRef=null;
  // --- building walls: per-instance fade through a faded companion InstancedMesh ---
  const ghosts=new Map(),members=new Map(),fadedWalls=new Map();
  let zero=null,world=null,inst=null;
  let wallRoot=null,wallOffset=[0,0,0];
  function instanceBox(mesh,i,out){
    world??=new T.Matrix4();inst??=new T.Matrix4();
    mesh.getMatrixAt(i,inst);world.multiplyMatrices(mesh.matrixWorld,inst);
    const e=world.elements;
    const hx=.5*(Math.abs(e[0])+Math.abs(e[4])+Math.abs(e[8])),hy=.5*(Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9])),
      hz=.5*(Math.abs(e[2])+Math.abs(e[6])+Math.abs(e[10]));
    return out.set(new T.Vector3(e[12]-hx,e[13]-hy,e[14]-hz),new T.Vector3(e[12]+hx,e[13]+hy,e[14]+hz));
  }
  function membersOf(index){
    if(members.has(index))return members.get(index);
    const s=SOLIDS[index],lo=s.lo.map((v,k)=>v-wallOffset[k]),hi=s.hi.map((v,k)=>v-wallOffset[k]);
    const out=[],solid=new T.Box3(new T.Vector3(...lo),new T.Vector3(...hi)),box=new T.Box3(),meet=new T.Box3();
    wallRoot.updateWorldMatrix(true,true);
    wallRoot.traverse(o=>{
      if(!o.isInstancedMesh||/glass|梯間外牆/.test(o.name)||o.parent?.name==='梯間外牆'||o.userData.isOcclusionGhost)return;
      const mat=Array.isArray(o.material)?o.material[0]:o.material;
      if(!mat||mat.opacity<=.3)return;
      const ids=[];
      for(let i=0;i<o.count;i++){
        instanceBox(o,i,box);
        if(!box.intersectsBox(solid))continue;
        const size=box.getSize(new T.Vector3()),volume=Math.max(1e-6,size.x*size.y*size.z);
        meet.copy(box).intersect(solid);const m=meet.getSize(new T.Vector3());
        if(m.x*m.y*m.z>=.5*volume)ids.push(i);
      }
      if(ids.length)out.push({mesh:o,ids});
    });
    members.set(index,out);return out;
  }
  function ghostOf(mesh){
    let g=ghosts.get(mesh);
    if(g)return g;
    const original=mesh.material,clone=m=>{
      const c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;
      c.transparent=true;c.opacity=Math.min(m.opacity,WALL_ALPHA);c.depthWrite=false;c.needsUpdate=true;return c;
    };
    const material=Array.isArray(original)?original.map(clone):clone(original);
    const ghost=new T.InstancedMesh(mesh.geometry,material,Math.max(1,mesh.count));
    ghost.userData.isOcclusionGhost=true;ghost.name=mesh.name+' (faded)';ghost.count=0;
    ghost.castShadow=false;ghost.receiveShadow=false;ghost.frustumCulled=false;
    ghost.position.copy(mesh.position);ghost.quaternion.copy(mesh.quaternion);ghost.scale.copy(mesh.scale);
    (mesh.parent||wallRoot).add(ghost);
    g={ghost,material,saved:new Map()};ghosts.set(mesh,g);return g;
  }
  function refreshGhost(mesh,g){
    let n=0;
    for(const [i,matrix] of g.saved){g.ghost.setMatrixAt(n++,matrix);}
    g.ghost.count=n;g.ghost.instanceMatrix.needsUpdate=true;
    mesh.instanceMatrix.needsUpdate=true;
  }
  function fadeWall(index){
    zero??=new T.Matrix4().makeScale(0,0,0);
    const list=membersOf(index);
    for(const {mesh,ids} of list){
      const g=ghostOf(mesh);
      for(const i of ids){if(g.saved.has(i))continue;const m=new T.Matrix4();mesh.getMatrixAt(i,m);g.saved.set(i,m);mesh.setMatrixAt(i,zero);}
      refreshGhost(mesh,g);
    }
    fadedWalls.set(index,list);
  }
  function restoreWall(index){
    for(const {mesh,ids} of fadedWalls.get(index)||[]){
      const g=ghosts.get(mesh);if(!g)continue;
      for(const i of ids){const m=g.saved.get(i);if(m){mesh.setMatrixAt(i,m);g.saved.delete(i);}}
      refreshGhost(mesh,g);
    }
    fadedWalls.delete(index);
  }
  function updateWalls(origin,targets,wall){
    if(wall.root!==wallRoot){resetWalls();wallRoot=wall.root;wallOffset=[wall.cx||0,0,wall.cy||0];}
    const owner=targets[0],head=owner&&[owner.x,owner.y+HEAD_LIFT,owner.z];
    const blocked=new Set(blockingWalls([origin.x,origin.y,origin.z],[...targets.map(t=>[t.x,t.y,t.z]),...(head?[head]:[])],SOLIDS,wallOffset));
    for(const index of [...fadedWalls.keys()])if(!blocked.has(index))restoreWall(index);
    for(const index of blocked)if(!fadedWalls.has(index))fadeWall(index);
  }
  function resetWalls(){
    for(const index of [...fadedWalls.keys()])restoreWall(index);
    for(const {ghost,material} of ghosts.values()){
      ghost.parent?.remove(ghost);ghost.dispose?.();for(const m of Array.isArray(material)?material:[material])m.dispose();
    }
    ghosts.clear();members.clear();wallRoot=null;
  }
  function fade(mesh){
    if(!cache.has(mesh)){
      const original=mesh.material;
      const clone=m=>{
        const c=m.clone();
        c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;
        c.transparent=true;c.opacity=Math.min(m.opacity,.25);c.depthWrite=false;c.needsUpdate=true;
        return c;
      };
      const faded=Array.isArray(original)?original.map(clone):clone(original);
      cache.set(mesh,{original,faded});
    }
    mesh.material=cache.get(mesh).faded;
  }
  function restore(mesh){const state=cache.get(mesh);if(state)mesh.material=state.original;}
  function reset(){
    for(const mesh of active)restore(mesh);
    active.clear();
    for(const {faded} of cache.values())for(const m of Array.isArray(faded)?faded:[faded])m.dispose();
    cache.clear();resetWalls();last=-Infinity;groupsRef=null;
  }
  return {reset,update(camera,targets,groups,now,wall=null){
    if(groups!==groupsRef){reset();groupsRef=groups;}
    if(now-last<80)return;
    last=now;
    camera.getWorldPosition(origin);
    const blocked=new Set();
    for(const point of targets){
      direction.copy(point).sub(origin);
      const distance=direction.length();
      if(distance<35)continue;
      ray.set(origin,direction.normalize());ray.near=2;ray.far=distance-22;
      for(const meshes of groups){
        if(ray.intersectObjects(meshes,false).length)for(const mesh of meshes)blocked.add(mesh);
      }
    }
    if(wall?.root)updateWalls(origin,targets,wall);
    for(const mesh of active)if(!blocked.has(mesh)){restore(mesh);active.delete(mesh);}
    for(const mesh of blocked)if(!active.has(mesh)){fade(mesh);active.add(mesh);}
  }};
}
