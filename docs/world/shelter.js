// Rain shelter: covered walkways (arcades, canopies, awnings) register footprints here, and the rain streaks
// skip them. A footprint is a convex quad with a roof height, so the check is a handful of cross products
// per streak and never needs a ray cast. Items are {pts:[[x,z]x4] (world metres, a ring), top} (world y).
const registries=new WeakMap();
export function shelterRegistry(context){
  let r=registries.get(context);
  if(!r){r={version:0,sources:new Map()};registries.set(context,r);}
  return r;
}
// Returns an unregister function.
export function registerShelters(context,items){
  const r=shelterRegistry(context),key=Symbol('shelters');
  r.sources.set(key,items);r.version++;
  return ()=>{if(r.sources.delete(key))r.version++;};
}
// Four-corner rectangle on the inward side of an edge (a -> b, outward normal n, depth metres).
export function arcadeFootprint(a,b,n,depth,top){
  return {pts:[[a[0],a[1]],[b[0],b[1]],[b[0]-n[0]*depth,b[1]-n[1]*depth],[a[0]-n[0]*depth,a[1]-n[1]*depth]],top};
}
// Packed scene-space shelters for the rain: 8 floats of corners per item, roofs in a parallel array.
export const MAX_SHELTERS=24;
export function createShelterSet(){
  const q=new Float32Array(MAX_SHELTERS*8),top=new Float32Array(MAX_SHELTERS);
  return {q,top,count:0};
}
// True when scene point (x,y,z) lies under a roof of the set. Allocation free.
export function sheltered(set,x,y,z){
  for(let k=0;k<set.count;k++){
    if(y>=set.top[k])continue;
    const o=k*8;
    let pos=0,neg=0;
    for(let i=0;i<4;i++){
      const j=(i+1)&3,ax=set.q[o+i*2],az=set.q[o+i*2+1];
      const c=(set.q[o+j*2]-ax)*(z-az)-(set.q[o+j*2+1]-az)*(x-ax);
      if(c>0)pos=1;else if(c<0)neg=1;
    }
    if(!(pos&&neg))return true;
  }
  return false;
}

// Model-space bounds (cm) come from the actual canopy slabs, including their trim.
export function registerPlanRoof(context, slab){
  const t=context.transform;
  if(!slab||!t?.planToWorld)return;
  const [x,y,z]=slab.c,[w,h,d]=slab.s;
  const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>t.planToWorld(x+a*w/2,z+b*d/2));
  return registerShelters(context,[{pts,top:t.altitude+(y+h/2-t.gradeCm)/100}]);
}
