import {OVERVIEW_PEAK} from './home_overview.js';
function distanceToBounds([x,z],[l,t,r,b]){
  return Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b));
}
// Build the summit and the terrain between it and the house first.
export function terrainPriority(bounds,home){
  return distanceToBounds(OVERVIEW_PEAK,bounds)+.25*distanceToBounds(home,bounds);
}

// Freeze the initial camera footprint for one pass. Panning cannot restart a
// costly layer or move the denominator. Normal streaming catches up afterwards.
export function warmStages(world,x,z){
  const layers=[...world.layers.values()].filter(l=>!l.lazy&&!(world.reduced&&l.optionalQuality));
  let index=0;
  return function step(budgetMs){
    const layer=layers[index];
    if(!layer)return {complete:true,done:index,total:index};
    const finished=world.update(x,z,{budgetMs,core:true,only:layer.id});
    if(finished)index++;
    return {complete:index===layers.length,done:index,total:layers.length,
      id:layer.id,fraction:finished?1:world.progress};
  };
}
