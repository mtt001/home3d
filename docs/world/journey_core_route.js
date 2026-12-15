import {CORE,CORE_WAYPOINTS} from '../building_core.js';
import {COURT} from './layers/courtyard.js';
// Named core points and the covered-walkway route share the same plan coordinates.
export function groundCoreRoute(access,points=CORE_WAYPOINTS,core=CORE,walkway=COURT.route){
  const {entrance:e,lobby:l}=core,y=core.floorHeights[0],grade=e.grade;
  const entrance=[(e.doorX0+e.doorX1)/2,y,e.north];
  const dest=access==='lift'?points.lift1F:points.stair1F;
  const inside=access==='lift'?[
    [ (e.west+core.west)/2,y,e.north+80 ],
    [ (e.west+core.west)/2,y,l.z1-l.clear/2 ],
    [ l.x0+l.clear/4,y,l.z1-l.clear/2 ],
    [ l.x0+l.clear/4,y,dest[2] ]
  ]:[[(e.doorX0+e.doorX1)/2,y,e.north+80]];
  // The first walkway point is the foot of the entrance steps.
  const outside=walkway.slice(0,-1).map(([x,z])=>[x,grade,z]);
  const court=[...outside].reverse();
  return [points.frontGate,...court,entrance,...inside,dest].map(p=>[...p]);
}
