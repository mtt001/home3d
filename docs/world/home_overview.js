// Route 1's named OSM summit, in world-origin metres east/south.
// The footprint bounds give the same home anchor used by createTransform.
export const OVERVIEW_PEAK=Object.freeze([-10.8,-511.3]);
const HOME_ANCHOR=[5.65,14.05];
export function overviewPose({cx,cy,aspect=1}){
  const dx=OVERVIEW_PEAK[0]-HOME_ANCHOR[0],dz=OVERVIEW_PEAK[1]-HOME_ANCHOR[1];
  const n=Math.hypot(dx,dz),east=dx/n,south=dz/n;
  const fit=Math.max(1,1.25/Math.max(.35,aspect));
  const target=[650-cx,530,350-cy];
  return {fov:58,target,camera:[target[0]-east*1500*fit,800*fit,target[2]-south*1500*fit]};
}
const KEY='home3d.world.enabled.v1';
export function readWorldPreference(storage=()=>globalThis.localStorage){
  try{return storage().getItem(KEY)!=='false';}catch{return true;}
}
export function writeWorldPreference(enabled,storage=()=>globalThis.localStorage){
  try{storage().setItem(KEY,String(!!enabled));}catch{}
}

// Keep the full-building overview available through reset and deep links.
export function openingView(search,items){
  const params=new URLSearchParams(search);
  if(params.get('view')==='planter')return 'planter';
  if(params.get('view')==='overview'||params.get('journey')==='1')return 'overview';
  return items.some(f=>f.category==='dog'&&f.visible!==false&&f.x>=608&&f.x<=945&&f.y<=380)
    ?'living':'overview';
}
export function livingPose({cx,cy,aspect=1}){
  const fit=Math.max(1,.91/Math.max(.35,aspect));
  const target=[762-cx,24,249-cy];
  return {fov:49,target,camera:[target[0],24+300*fit,target[2]+248*fit]};
}
