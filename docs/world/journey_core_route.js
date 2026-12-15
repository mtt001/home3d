import {CORE,CORE_WAYPOINTS} from '../building_core.js';
import {COURT} from './layers/courtyard.js';
// Walking line from the gate opening to the guard room spot (450,-850), clear of the gate wall, the gate leaves and the booth.
export const GATE_APPROACH=Object.freeze([[-6,-1070],[28,-1090],[80,-1058],[135,-1015],[300,-1020]]);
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
  // The covered walkway swings out to (190,-1280) and back, which runs through the brick gate wall (x 115..127, z -1319..-1117)
  // and beside the swung-open white gate leaf (z about -1200). Walking in, the owner goes through the gate opening instead.
  const court=[...outside].reverse();
  if(walkway===COURT.route){
    const bend=court.findIndex(p=>p[0]===450&&p[2]===-850);
    if(bend>0)court.splice(0,bend,...GATE_APPROACH.map(([x,z])=>[x,grade,z]));
    // The lobby door swings outward and lies along z -340..-480 at x 1030: leave the steps' foot straight out before turning west.
    court.splice(court.length-1,0,[1062,grade,-530]);
  }
  return [points.frontGate,...court,entrance,...inside,dest].map(p=>[...p]);
}
