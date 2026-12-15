import {OVERVIEW_PEAK} from './home_overview.js';
function distanceToBounds([x,z],[l,t,r,b]){
  return Math.hypot(Math.max(l-x,0,x-r),Math.max(t-z,0,z-b));
}
// Build the summit and the terrain between it and the house first.
export function terrainPriority(bounds,home){
  return distanceToBounds(OVERVIEW_PEAK,bounds)+.25*distanceToBounds(home,bounds);
}
