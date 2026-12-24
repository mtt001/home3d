// 四季生活: one shrub in four flowers in spring (azaleas). Colour only, on the shrubs vegetation.js already draws.
import {observeSeason} from './weather.js';

export function bloomShrubs(T,mesh){
  if(!mesh.instanceColor)return ()=>{};
  const base=mesh.instanceColor.array.slice();
  return observeSeason(season=>{
    const a=mesh.instanceColor.array;a.set(base);
    // Instance colour multiplies the leaf green, so the pink is pushed past one.
    if(season==='spring')for(let i=0;i<a.length;i+=12){a[i]*=2.7;a[i+1]*=.75;a[i+2]*=2;}
    mesh.instanceColor.needsUpdate=true;
  });
}
