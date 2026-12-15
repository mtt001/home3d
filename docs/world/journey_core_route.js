import {CORE,CORE_WAYPOINTS} from '../building_core.js';
import {COURT} from './layers/courtyard.js';
// Named core points and the covered-walkway route share the same plan coordinates.
export function groundCoreRoute(access,points=CORE_WAYPOINTS,core=CORE,walkway=COURT.route){
  const {entrance:e,lobby:l}=core,y=core.floorHeights[0],grade=e.grade;
  const entrance=[(e.doorX0+e.doorX1)/2,y,e.north];
  const dest=access==='lift'?points.lift1F:points.stair1F;
  // The 門廳/梯廳 is the strip x 945..1157 between the 管理室's west wall and the lift: walk down its middle to the lift door
  // (the old route went through the 管理室 and 茶水間 walls, which have no door on that line).
  const lobbyX=(l.x0+l.x1)/2-12;
  const inside=access==='lift'?[
    [ lobbyX,y,e.north+80 ],
    [ lobbyX,y,dest[2] ]
  ]:[[(e.doorX0+e.doorX1)/2,y,e.north+80]];
  // The first walkway point is the foot of the entrance steps.
  const outside=walkway.slice(0,-1).map(([x,z])=>[x,grade,z]);
  const court=[...outside].reverse();
  return [points.frontGate,...court,entrance,...inside,dest].map(p=>[...p]);
}
