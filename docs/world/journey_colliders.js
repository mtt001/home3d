// Solid things the owner and the dogs must walk around, and the cameras must stay out of (plan cm, absolute y).
// One list for the audit test and for the camera: lift door leaves (when closed), the guard house and its awning posts,
// the east garden wall, the garden lights, the gate posts and the 1F room walls.
import {CORE,plan1FSolids} from '../building_core.js';
import {COURT} from './layers/courtyard.js';
import {GUARDHOUSE as GH} from './layers/guardhouse.js';
import {GATE} from './layers/gate.js';

const GRADE=CORE.entrance.grade,F1=CORE.floorHeights[0],L=CORE.lift;
const box=(name,x0,x1,y0,y1,z0,z1,extra={})=>({name,lo:[x0,y0,z0],hi:[x1,y1,z1],...extra});

// The covered walkway was removed (the window photos show an open plaza); kept so callers see no posts.
export function pergolaPosts(){return [];}
// The two lift door leaves of one floor (index into CORE.floorHeights). They slide away when the doors open.
export function liftDoorLeaves(floor){
  const f=CORE.floorHeights[floor];
  return [box('lift door leaf',1155,1160,f,f+L.doorHeight,L.doorZ0,L.doorZ1,{door:true,floor})];
}
export const LIFT_DOOR_FLOORS=[0,3];
export function groundColliders(){
  const out=[],h=GATE.postSize/2,E=COURT.eastWall,B=COURT.bollard;
  out.push(box('guard house',GH.x0-6,GH.x1+6,GRADE,GRADE+GH.roof[1]+GH.parapet.back,GH.z0-6,GH.z1+6));
  const tip=GH.awning.profile.at(-1);
  for(const x of GH.awning.posts)out.push(box('guard awning post',x-3,x+3,GRADE,GRADE+tip[1],GH.z1+tip[0]-8,GH.z1+tip[0]-2));
  out.push(box('garden wall E',E.x,E.x+E.thick,GRADE,GRADE+E.high,E.z1,E.z0));
  for(const [x,z] of COURT.bollards)out.push(box('garden light',x-B.size/2,x+B.size/2,GRADE,GRADE+B.high+9,z-B.size/2,z+B.size/2));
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
// The 1F lobby's north door (building_core: a 140 x 230 leaf hinged at x 1030, z -340, swinging outward to lie along z -340..-480).
const E=CORE.entrance;
// `pad` thickens the open leaf sideways and past its free end (cm): the camera solid uses 45 so the lens never sits a hand's width from
// the grey slab (the dark column that filled the screen in the courtyard).
export function lobbyDoorLeaf(open,pad=0){
  const y0=GRADE,y1=F1+230;   // the leaf hangs over the entrance steps, which a dog must not squeeze under
  return open?box('lobby door leaf (open)',E.doorX0-4-pad,E.doorX0+4+pad,y0,y1,E.north-142-pad,E.north+2,{door:true,padded:pad>0})
    :box('lobby door leaf (shut)',E.doorX0,E.doorX1,y0,y1,E.north-3,E.north+3,{door:true});
}
export const LOBBY_DOOR_AT=[(E.doorX0+E.doorX1)/2,F1,E.north];
// The door opens when the owner or a dog comes within OPEN_R and stays open while anyone (or the lens) is still near, so the
// leaf is never half-swung across the lens or the path. `prev` is the previous state (true = open).
export const LOBBY_OPEN_R=650,LOBBY_HOLD_R=1000,LOBBY_HOLD_CAMERA=600;
export function lobbyDoorTarget(party,camera,prev){
  const d=p=>Math.hypot(p[0]-LOBBY_DOOR_AT[0],(p[1]-LOBBY_DOOR_AT[1])*.5,p[2]-LOBBY_DOOR_AT[2]);
  const near=Math.min(...party.map(d));
  if(near<LOBBY_OPEN_R)return true;
  return !!prev&&(near<LOBBY_HOLD_R||!!(camera&&d(camera)<LOBBY_HOLD_CAMERA));
}
// Is the lens within `reach` cm of the lobby door's leaf (open or shut)? The player then stops drawing the slab.
export const LEAF_FADE_REACH=90;
export function leafTooClose(cam,open,reach=LEAF_FADE_REACH){
  const b=lobbyDoorLeaf(open);
  const d=Math.hypot(Math.max(b.lo[0]-cam[0],0,cam[0]-b.hi[0]),Math.max(b.lo[1]-cam[1],0,cam[1]-b.hi[1]),Math.max(b.lo[2]-cam[2],0,cam[2]-b.hi[2]));
  return d<reach;
}
// The slab also fades out as the lens comes within 3 m: fully drawn from 3 m, gone at 1.5 m (smooth in between), so an open leaf that
// sits at the left edge of the courtyard frame no longer blocks the view.
export const LEAF_FADE_FAR=300,LEAF_FADE_NEAR=150;
export function leafOpacity(cam,open,far=LEAF_FADE_FAR,near=LEAF_FADE_NEAR){
  const b=lobbyDoorLeaf(open);
  const d=Math.hypot(Math.max(b.lo[0]-cam[0],0,cam[0]-b.hi[0]),Math.max(b.lo[1]-cam[1],0,cam[1]-b.hi[1]),Math.max(b.lo[2]-cam[2],0,cam[2]-b.hi[2]));
  const t=Math.max(0,Math.min(1,(d-near)/(far-near)));
  return t*t*(3-2*t);
}
export function activeColliders(lift,gate=1,lobbyOpen=true){
  cached??=groundColliders();
  const list=[...cached,lobbyDoorLeaf(lobbyOpen)];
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
