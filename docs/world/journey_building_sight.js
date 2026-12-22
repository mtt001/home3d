// Which buildings stand between the outdoor camera and the owner (world metres). A grid over the footprints, so a
// query looks only at the few buildings beside each sample of the sight line: no raycasts over the street meshes.
import {inPolygon,segmentDistance} from './layers/vegetation.js';
import {withInfill} from './layers/neighbour_facades.js';
import {isHomeBuilding} from './layers/buildings.js';

// LENS: awnings, canopies and balconies reach this far out of a footprint; a lens there fills the screen with them.
const CELL=10,STEP=.75,NEAR_OWNER=1,LENS=1.4;
export function createBuildingSight(buildings,ground){
  const grid=new Map();
  for(const b of withInfill(buildings)){
    if(isHomeBuilding(b))continue;
    const xs=b.p.map(p=>p[0]),zs=b.p.map(p=>p[1]);
    // The same top as the drawn walls (buildings_detail.js).
    const item={p:b.p,top:Math.max(b.b,...b.p.map(p=>ground(...p)))+b.h};
    for(let i=Math.floor((Math.min(...xs)-LENS)/CELL);i<=Math.floor((Math.max(...xs)+LENS)/CELL);i++)
      for(let j=Math.floor((Math.min(...zs)-LENS)/CELL);j<=Math.floor((Math.max(...zs)+LENS)/CELL);j++){
        const key=i+','+j;let list=grid.get(key);if(!list)grid.set(key,list=[]);list.push(item);
      }
  }
  // from: the owner's head, to: the lens; each [x,y,z]. The last metre at the owner is skipped (arcades, eaves).
  return function blocked(from,to){
    const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2],length=Math.hypot(dx,dz),n=Math.ceil(length/STEP);
    for(let k=1;k<=n;k++){
      const f=k/n;if(f*length<NEAR_OWNER&&k<n)continue;
      const x=from[0]+dx*f,z=from[2]+dz*f,list=grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL));
      if(!list)continue;
      const y=from[1]+dy*f;
      for(const b of list)if(y<b.top&&(inPolygon([x,z],b.p)||
        k===n&&b.p.some((p,i)=>segmentDistance([x,z],p,b.p[(i+1)%b.p.length])<LENS)))return true;
    }
    return false;
  };
}
