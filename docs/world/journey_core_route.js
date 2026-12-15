import {CORE,CORE_WAYPOINTS} from '../building_core.js';
// Named building-core points are the authority for the ground-floor route.
export function groundCoreRoute(access,points=CORE_WAYPOINTS,core=CORE){
  const {entrance:e,lobby:l}=core;
  const entrance=[(e.doorX0+e.doorX1)/2,core.floorHeights[0],e.north];
  const lobby=[(l.x0+l.x1)/2,core.floorHeights[0],(l.z0+l.z1)/2];
  return [points.frontGate,points.guardroom,points.courtyard,entrance,lobby,
    access==='lift'?points.lift1F:points.stair1F].map(p=>[...p]);
}
