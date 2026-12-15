// Fade whole furniture pieces only while they obstruct the walking party.
export function createJourneyOcclusion(T){
  const ray=new T.Raycaster(),direction=new T.Vector3(),origin=new T.Vector3();
  const cache=new Map(),active=new Set();
  let last=-Infinity,groupsRef=null;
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
    cache.clear();last=-Infinity;groupsRef=null;
  }
  return {reset,update(camera,targets,groups,now){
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
    for(const mesh of active)if(!blocked.has(mesh)){restore(mesh);active.delete(mesh);}
    for(const mesh of blocked)if(!active.has(mesh)){fade(mesh);active.add(mesh);}
  }};
}
