// Solid things the owner and the dogs must walk around, and the cameras must stay out of (plan cm, absolute y).
// One list for the audit test and for the camera: lift door leaves (when closed), pergola posts, planters, benches, the guard
// booth, the gate posts and the 1F room walls.
import {CORE,plan1FSolids} from '../building_core.js';
import {COURT,courtyardLayout} from './layers/courtyard.js';
import {GATE} from './layers/gate.js';

const GRADE=CORE.entrance.grade,F1=CORE.floorHeights[0],L=CORE.lift;
const box=(name,x0,x1,y0,y1,z0,z1,extra={})=>({name,lo:[x0,y0,z0],hi:[x1,y1,z1],...extra});

export function pergolaPosts(){
  const A=COURT.awning,h=A.post/2;
  return courtyardLayout().posts.map(([x,z,top])=>box('pergola post',x-h,x+h,GRADE,top-A.beam,z-h,z+h));
}
// The two lift door leaves of one floor (index into CORE.floorHeights). They slide away when the doors open.
export function liftDoorLeaves(floor){
  const f=CORE.floorHeights[floor];
  return [box('lift door leaf',1155,1160,f,f+L.doorHeight,L.doorZ0,L.doorZ1,{door:true,floor})];
}
export const LIFT_DOOR_FLOORS=[0,3];
export function groundColliders(){
  const {planter:P,bench:B}=COURT,out=[...pergolaPosts()];
  for(const [x,z,yaw] of COURT.planters){const w=(yaw?P.wid:P.len)/2,d=(yaw?P.len:P.wid)/2;out.push(box('planter',x-w,x+w,GRADE,GRADE+P.high,z-d,z+d));}
  for(const [x,z,yaw] of COURT.benches){const w=(yaw?B.wid:B.len)/2,d=(yaw?B.len:B.wid)/2;out.push(box('bench',x-w,x+w,GRADE,GRADE+B.seat,z-d,z+d));}
  const b=GATE.booth,h=GATE.postSize/2;
  out.push(box('guard booth',b.x0,b.x1,GRADE,GRADE+b.glass,b.z0,b.z1));
  for(const z of GATE.posts)out.push(box('gate post',GATE.x-h,GATE.x+h,GRADE,GRADE+GATE.postHigh,z-h,z+h));
  // The brick wall beside the gate opening, and the white gate's leaves swung open (measured in the scene: they lie along x -3..184).
  out.push(box('gate wall',115,127,GRADE,GRADE+262,-1319,-1117));
  out.push(box('gate leaf open N',-3,184,GRADE,GRADE+170,-1216,-1186),box('gate leaf open S',-3,184,GRADE,GRADE+170,-934,-915));
  for(const r of plan1FSolids())out.push(box('1F '+r.kind,r.x0,r.x1,F1+r.h0,F1+r.h1,r.z0,r.z1));
  return out;
}
// Does a body (circle radius r, from y to y+height at a point) overlap a collider?
export function bodyHits(p,r,height,list){
  const [x,y,z]=p;
  return list.find(c=>x>c.lo[0]-r&&x<c.hi[0]+r&&z>c.lo[2]-r&&z<c.hi[2]+r&&y+height>c.lo[1]+2&&y+8<c.hi[1])??null;
}
export const pointInside=(p,c,m=0)=>p.every((v,i)=>v>c.lo[i]-m&&v<c.hi[i]+m);

let cached=null;
// Floors (index into CORE.floorHeights) whose landing door is shut: every floor except the one the car stands at with open doors.
export const shutLiftFloors=lift=>LIFT_DOOR_FLOORS.filter(f=>!(lift&&lift.floor===f&&lift.open>.05));
// Ground colliders plus the lift door leaves of the floors whose doors are shut. `lift` is journeyLiftState(): the car is at
// lift.floor and its doors are `open` (0 shut .. 1 open); every other floor's landing door is shut.
// The white gate's shut leaves close the opening between x -19..6.
export const OFFICE_GATE_SHUT=[box('gate leaf shut N',-19,6,GRADE,GRADE+170,-1212,-1066),box('gate leaf shut S',-19,6,GRADE,GRADE+170,-1065,-918)];
// 0 shut .. 1 open from the distance (cm) of the nearest party member to the gate. Open before anyone is near, so no leaf ever
// swings across a body (it used to open only from 200 cm and swept the path).
export const officeGateAmount=distance=>{const t=1-Math.max(0,Math.min(1,(distance-700)/500));return t*t*(3-2*t);};
export function activeColliders(lift,gate=1){
  cached??=groundColliders();
  const list=[...cached];
  for(const f of shutLiftFloors(lift))list.push(...liftDoorLeaves(f));
  if(gate<.99)list.push(...OFFICE_GATE_SHUT);
  return list;
}
// Slide a point out of any collider it is inside (nearest edge), keeping `r` clear. Used on the dogs every frame so they walk
// around planters, posts, walls and shut doors instead of through them.
export function pushOutOf(p,r,height,list,y=p[1]??0){
  for(let pass=0;pass<3;pass++){
    const c=bodyHits([p[0],y,p[2]],r,height,list);if(!c)return p;
    const dl=p[0]-(c.lo[0]-r),dr=(c.hi[0]+r)-p[0],dt=p[2]-(c.lo[2]-r),db=(c.hi[2]+r)-p[2],m=Math.min(dl,dr,dt,db);
    if(m===dl)p[0]=c.lo[0]-r-.5;else if(m===dr)p[0]=c.hi[0]+r+.5;else if(m===dt)p[2]=c.lo[2]-r-.5;else p[2]=c.hi[2]+r+.5;
  }
  return p;
}
