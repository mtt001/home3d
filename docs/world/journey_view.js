// Coordinates are plan centimetres.
export function inJourneyCabin([x,y,z],type){
  return (type==='indoor-walk'||type?.startsWith('lift'))&&
    x>1157&&x<1320&&z>288&&z<396&&y>=-1020&&y<=0;
}
import {CORE,CORE_WAYPOINTS,plan1FSolids} from '../building_core.js';
import {COURT} from './layers/courtyard.js';
import {GUARDHOUSE as GH} from './layers/guardhouse.js';
import {stairwellEnclosure} from '../building_core_stairwell.js';
import {groundColliders,liftDoorLeaves,shutLiftFloors,LIFT_DOOR_FLOORS,lobbyDoorLeaf} from './journey_colliders.js';

// 4C interior walls, read-only from docs/model.json (the same data index.html builds its walls from).
// Plan cm: model x -> plan x, model y -> plan z, floor of the 4F unit at y 0. Door and sliding-door
// gaps are already gaps in the wall list; only their lintels are added.
async function loadModel(){
  try{
    const url=new URL('../model.json',import.meta.url);
    if(url.protocol==='file:'){const fs=await import('node:fs');return JSON.parse(fs.readFileSync(url,'utf8'));}
    if(globalThis.homeModel)return globalThis.homeModel;   // index.html already has it
    return await (await fetch(url)).json();
  }catch(e){return null;}
}
const MODEL=await loadModel();
export function home4CSolids(model=MODEL){
  const out=[];
  const box=(name,ax0,ax1,bx0,bx1,y0,y1,alongX)=>out.push(alongX?
    {name,lo:[ax0,y0,bx0],hi:[ax1,y1,bx1]}:{name,lo:[bx0,y0,ax0],hi:[bx1,y1,ax1]});
  for(const w of model?.walls??[]){
    const h=w.h??model.wallHeight??280,r=w.t/2,alongX=w.y0===w.y1;
    const a0=alongX?Math.min(w.x0,w.x1):Math.min(w.y0,w.y1),a1=alongX?Math.max(w.x0,w.x1):Math.max(w.y0,w.y1);
    const c=alongX?w.y0:w.x0;
    box('4C wall',a0-r,a1+r,c-r,c+r,0,h,alongX);
  }
  for(const o of model?.openings??[]){
    if(o.type!=='door'&&o.type!=='slide'||!(o.top<(model.wallHeight??280)))continue;
    const alongX=o.y0===o.y1,c=alongX?o.y0:o.x0,r=(o.t??15)/2;
    const a0=alongX?Math.min(o.x0,o.x1):Math.min(o.y0,o.y1),a1=alongX?Math.max(o.x0,o.x1):Math.max(o.y0,o.y1);
    box('4C door lintel',a0,a1,c-r,c+r,o.top,model.wallHeight??280,alongX);
  }
  return out;
}
// Furniture in the entry zone (the 玄關 and its neighbourhood) as plan boxes. They are not solids (the camera may not be pushed by
// them, the owner may walk round them) but they hide the owner from a camera that stands behind them, so the framing code keeps
// the sight line to the owner's head and chest clear of them instead of relying on the runtime fade alone.
export function home4CFurniture(model=MODEL,{x0=700,z0=430,all=false}={}){
  const out=[];
  for(const f of model?.furniture??[]){
    if(!(f.w>0&&f.d>0&&f.h>0))continue;
    if(all){if(f.h<40||f.x+f.w/2<420||f.y+f.d/2<430)continue;}
    else{if(!(f.x>=x0&&f.y>=z0))continue;if(!/^(玄關|客廳掃描|書桌)/.test(f.id))continue;}
    // 「…（鞋櫃上）」 sits on top of the 鞋櫃 (105 cm).
    const base=/鞋櫃上/.test(f.name)?105:0;
    out.push({name:'furniture '+f.name,lo:[f.x-f.w/2,base,f.y-f.d/2],hi:[f.x+f.w/2,base+f.h,f.y+f.d/2]});
  }
  return out;
}
// The sliding doors of the flat (和室障子拉門 with its lattice, 廚房拉門 with glass). They are not registered solids (the owner may
// walk through the opening) but a lens must never stand on the wrong side of one or touch it: the framing code treats them as
// walls for the camera only.
export function home4CSlides(model=MODEL){
  return (model?.openings??[]).filter(o=>o.type==='slide'&&o.y0===o.y1).map(o=>{
    const r=(o.t??15)/2;
    return {name:'4C sliding door',lo:[Math.min(o.x0,o.x1),0,o.y0-r],hi:[Math.max(o.x0,o.x1),o.top??210,o.y0+r]};
  });
}
export const SLIDING_DOORS=home4CSlides();
export const FOYER_FURNITURE=home4CFurniture();
// Every standing piece (40 cm and higher) in the dining/entry half of the flat, for lens clearance.
export const CAMERA_FURNITURE=home4CFurniture(MODEL,{all:true});
// Stairwell (梯間) enclosure walls, 1F-4F. The glass strips and the roof cap are not solids.
export function stairwellSolids(){
  return stairwellEnclosure(CORE,null).filter(b=>b.kind==='wall'&&b.side!=='R').map(b=>
    ({name:'stairwell wall '+b.group,lo:[b.x0,b.y0,b.z0],hi:[b.x1,b.y1,b.z1]}));
}

// Registered solids the follow camera must stay out of (plan cm, absolute y).
const GRADE=CORE.entrance.grade,F1=CORE.floorHeights[0],L=CORE.lift;
const solid=(name,x0,x1,y0,y1,z0,z1)=>({name,lo:[x0,y0,z0],hi:[x1,y1,z1]});
function buildSolids(){
  const out=[
    // Guard house at the north end of the gate (parapet roof) and its curved awning over the courtyard side.
    solid('guard house',GH.x0-6,GH.x1+6,GRADE,GRADE+GH.roof[1]+GH.parapet.back+5,GH.z0-6,GH.z1+6),
    solid('guard awning',GH.awning.x0,GH.awning.x1,GRADE+GH.awning.profile.at(-1)[1]-4,GRADE+GH.awning.profile[0][1]+2,GH.z1,GH.z1+GH.awning.profile.at(-1)[0]+2),
    // Gate posts (the leaves swing out of the way when the party approaches).
    solid('gate post N',-103,-85,GRADE,GRADE+210,-1329,-1311),
    solid('gate post S',-103,-85,GRADE,GRADE+210,-919,-901),
    // Lobby north wall around the door, with the lintel above it.
    solid('lobby north wall W',930,CORE.entrance.doorX0,F1,F1+420,-355,-340),
    solid('lobby north wall E',CORE.entrance.doorX1,1339,F1,F1+420,-355,-340),
    solid('lobby north lintel',CORE.entrance.doorX0,CORE.entrance.doorX1,F1+230,F1+420,-355,-340),
    // Lift shaft walls (the door gap is open at z 302..382) on every floor.
    solid('shaft north',L.x0,L.x1+12,-1100,320,L.z0-12,L.z0),
    solid('shaft south',L.x0,L.x1+12,-1100,320,L.z1,L.z1+12),
    solid('shaft east',L.x1,L.x1+12,-1100,320,L.z0,L.z1),
    solid('shaft west N',L.x0-12,L.x0,-1100,320,L.z0,L.doorZ0),
    solid('shaft west S',L.x0-12,L.x0,-1100,320,L.doorZ1,L.z1),
    solid('shaft door lintel',L.x0-12,L.x0,F1+L.doorHeight,320,L.doorZ0,L.doorZ1),
    solid('shaft door lintel 4F',L.x0-12,L.x0,L.doorHeight,320,L.doorZ0,L.doorZ1)
  ];
  // The car body (back wall, side walls, ceiling) where it rests at 4F and 1F.
  // East garden wall (the courtyard's other fittings are flush paving, beds and planting).
  const E=COURT.eastWall;out.push(solid('garden wall E',E.x,E.x+E.thick,GRADE,GRADE+E.high+5,E.z1,E.z0));
  // 1F rooms (heights are relative to the 1F floor).
  for(const r of plan1FSolids())out.push(solid('1F room '+r.kind,r.x0,r.x1,F1+r.h0,F1+r.h1,r.z0,r.z1));
  out.push(...home4CSolids(),...stairwellSolids());
  return out;
}
export const SOLIDS=buildSolids();
// The car body (back wall, side walls, ceiling) where it rests at 4F and 1F. While the party is
// riding in it the car moves with them and its walls are not obstacles, so these only count outside.
export const CAR_SOLIDS=[0,CORE.floorHeights[0]].flatMap(f=>[
  solid('car back wall',1310,1317,f,f+246,288,396),solid('car side wall N',1177,1317,f,f+240,288,294),
  solid('car side wall S',1177,1317,f,f+240,390,396),solid('car ceiling',1177,1317,f,f+246,288,396)].map((c,i)=>
    i===3?{...c,lo:[c.lo[0],f+240,c.lo[2]]}:c));
// The white gate's open leaves are solid for the camera too; the lift door leaves are solid while
// their door is shut (the player and the audit call setLiftDoors() with the lift state every frame).
const CAMERA_DOOR_PAD=20;
const FIXED=groundColliders().filter(c=>/pergola/.test(c.name));
let doorKey='0,3,L1',ALL_SOLIDS=[...SOLIDS,...CAR_SOLIDS,...FIXED,...LIFT_DOOR_FLOORS.flatMap(liftDoorLeaves),lobbyDoorLeaf(true,CAMERA_DOOR_PAD)];
const DOOR_SETS=new Map();
// lobbyOpen: the 1F lobby's north door (open leaf lies along z -340..-480; shut leaf closes the doorway). Default open.
export function setLiftDoors(lift,lobbyOpen=true){
  const key=shutLiftFloors(lift).join(',')+',L'+(lobbyOpen?1:0);
  if(key===doorKey)return;
  doorKey=key;
  if(!DOOR_SETS.has(key))DOOR_SETS.set(key,[...SOLIDS,...CAR_SOLIDS,...FIXED,...shutLiftFloors(lift).flatMap(liftDoorLeaves),lobbyDoorLeaf(lobbyOpen,CAMERA_DOOR_PAD)]);
  ALL_SOLIDS=DOOR_SETS.get(key);
}
// Solids that apply for a look-at point: everything, except the car while the owner is in it.
export function solidsAround(target){
  const inCar=target[0]>1157&&target[0]<1320&&target[2]>288&&target[2]<396&&target[1]>=-1020&&target[1]<=320;
  return inCar?SOLIDS:ALL_SOLIDS;
}

function inside(p,s,margin){
  for(let i=0;i<3;i++)if(p[i]<=s.lo[i]-margin||p[i]>=s.hi[i]+margin)return false;
  return true;
}
export function solidAt(p,margin=0,list=ALL_SOLIDS){return list.find(s=>inside(p,s,margin))??null;}
// Entry fraction (0..1) of the segment a->b into the box, or 1 when it never enters.
function entry(a,b,s,margin=0){
  let enter=0,exit=1;
  for(let i=0;i<3;i++){
    const lo=s.lo[i]-margin,hi=s.hi[i]+margin,d=b[i]-a[i];
    if(Math.abs(d)<1e-8){if(a[i]<=lo||a[i]>=hi)return 1;continue;}
    const p=(lo-a[i])/d,q=(hi-a[i])/d;
    enter=Math.max(enter,Math.min(p,q));exit=Math.min(exit,Math.max(p,q));
    if(enter>=exit)return 1;
  }
  return enter;
}
// First fraction along a->b where a solid is entered (1 when clear).
export function firstHit(a,b,margin=0,list=ALL_SOLIDS){
  let best=1;
  for(const s of list)best=Math.min(best,entry(a,b,s,margin));
  return best;
}
export const segmentBlocked=(a,b,margin=0,list)=>firstHit(a,b,margin,list)<1;

// Follow camera in the courtyard / 警衛室 stages: stays behind the owner at a normal follow
// height. Candidate spots are tried in order; each is pulled in along its own ray (keeping the
// height-to-distance ratio, so it never ends up overhead) and rejected when it would have to get
// closer than MIN_DISTANCE.
// Pull a camera in along its owner-to-camera ray so it never sits inside, or looks through, a
// registered solid (walls of the lobby, lift shaft, rooms, planters ...). Solids that contain the
// owner's own look-at point are ignored, so standing in a doorway cannot collapse the camera.
// True when a camera at `c` is outside every solid and sees both the look-at point and the owner's
// head (solids that contain the owner's own point are ignored, as in pullFromSolids).
export function cameraClear(c,t,margin=8){
  const list=solidsAround(t);
  for(const o of [t,[t[0],t[1]+80,t[2]]]){
    const mine=list.filter(s=>!inside(o,s,margin+1));
    if(solidAt(c,0,mine)||firstHit(o,c,margin,mine)<1)return false;
  }
  return true;
}
// `lobby`: also the 1F lobby and the courtyard (on a window that is wide enough: a narrow phone window cannot afford the lag, it
// needs the lens to be where the dogs are at once).
// Places where the follow camera is smoothed (4F home and landing, the stair strip): a speed-limited
// glide instead of a jump when the ideal camera changes abruptly (turns, door frames, wall edges).
export function smoothZone(t,lobby=false){
  if(Math.abs(t[1]-75)<45&&t[0]<1150)return true;                      // 4F flat and lobby (owner y 0)
  if(lobby&&t[1]>-1010&&t[1]<-900&&t[0]>-560&&t[0]<1345&&t[2]>-1320&&t[2]<740)return true; // 1F lobby and courtyard (owner y -1020)
  return t[0]>1025&&t[0]<1345&&t[2]>-350&&t[2]<215&&t[1]>-925&&t[1]<330; // stairwell strip above the 1F lobby floor
}
export function pullFromSolids(view,margin=8,keep=170,swing=true){
  const t=view.target,c=view.camera;
  // The look-at point and the owner's head must both be visible from the camera.
  const origins=[t,[t[0],t[1]+80,t[2]]].map(o=>({o,list:solidsAround(t).filter(s=>!inside(o,s,margin+1))}));
  const dx=c[0]-t[0],dy=c[1]-t[1],dz=c[2]-t[2],len=Math.hypot(dx,dy,dz);
  if(len<1e-6)return view;
  const reach=(p)=>{
    const l=Math.hypot(p[0]-t[0],p[1]-t[1],p[2]-t[2]);
    let best=l;
    for(const {o,list} of origins){
      const hit=firstHit(o,p,margin,list);
      const d=hit>=1&&!solidAt(p,0,list)?l:Math.max(0,hit*l-margin);
      best=Math.min(best,d);
    }
    return best;
  };
  const along=reach(c);
  const at=(k)=>({target:t,camera:t.map((v,i)=>v+(c[i]-v)*k)});
  if(along>=len-1e-6)return view;
  if(along>=Math.min(keep,len)||!swing)return at(Math.max(along,Math.min(60,len))/len);
  // Too close to the wall to frame the owner: swing the camera round the owner instead of
  // collapsing it onto them. Same height offset and distance, tried alternately left and right.
  const h=Math.hypot(dx,dz),base=Math.atan2(dz,dx);
  let best={d:along,camera:at(along/len).camera};
  for(const a of [.5,-.5,1,-1,1.57,-1.57,2.4,-2.4,Math.PI]){
    const p=[t[0]+Math.cos(base+a)*h,c[1],t[2]+Math.sin(base+a)*h],d=reach(p);
    if(d<Math.min(keep,len))continue;
    const k=Math.min(1,d/Math.hypot(p[0]-t[0],p[1]-t[1],p[2]-t[2]));
    return {target:t,camera:t.map((v,i)=>v+(p[i]-v)*k)};
  }
  // Fully boxed in: lift the camera over the owner at the best free distance.
  return {target:t,camera:best.camera};
}
const MIN_DISTANCE=190,CAMERA_RISE=95;
// `memory` (optional, an object the caller keeps): hysteresis for the wall-side choice. The candidate list is ordered by the
// direction behind the owner, which swings with every corner of the path; next to a wall two sides alternate and the lens
// flipped between them within a few frames. The side that was used a moment ago stays while it is still valid and not
// turned away from the owner's back (HOLD_TURN); a new side is taken only when the old one is blocked.
export const HOLD_TURN=2.9,MEMORY_REACH=150;
export function courtyardCamera(position,trail,accept=null,memory=null){
  const [x,y,z]=position,target=[x,y+95,z];
  let bx=trail?trail[0]-x:0,bz=trail?trail[2]-z:0;
  const bl=Math.hypot(bx,bz);
  if(bl<1e-6){bx=1;bz=0;}else{bx/=bl;bz/=bl;}
  const turn=(a)=>[bx*Math.cos(a)-bz*Math.sin(a),bx*Math.sin(a)+bz*Math.cos(a)];
  const place=(ux,uz,distance)=>{
    const desired=[x+ux*distance,y+95+CAMERA_RISE+distance*.06,z+uz*distance];
    const hit=firstHit(target,desired,14);
    const fraction=hit<1?hit-14/distance:1;
    if(fraction*distance<MIN_DISTANCE)return null;
    const camera=desired.map((v,i)=>target[i]+(v-target[i])*Math.min(1,fraction));
    if(solidAt(camera,6)||(accept&&!accept(camera)))return null;
    return {camera,fraction,d:fraction*distance};
  };
  if(memory&&memory.pos&&Math.hypot(memory.pos[0]-x,memory.pos[2]-z)<MEMORY_REACH){
    const back=Math.atan2(bz,bx);let off=memory.a-back;off-=2*Math.PI*Math.round(off/(2*Math.PI));
    if(Math.abs(off)<=HOLD_TURN){
      // The remembered side first, then the nearest sides on either hand (a small orbit round the owner, not a jump to the other
      // side of the room).
      for(const d of [0,.15,-.15,.3,-.3,.45,-.45,.6,-.6,.8,-.8,1,-1]){
        const a=memory.a+d;let o2=a-back;o2-=2*Math.PI*Math.round(o2/(2*Math.PI));
        if(Math.abs(o2)>HOLD_TURN)continue;
        const r=place(Math.cos(a),Math.sin(a),memory.distance);
        if(r){memory.pos=[x,y,z];memory.a=a;return {camera:r.camera,target};}
      }
    }
  }
  // [angle from straight behind, distance]
  const tries=[[0,330],[.5,330],[-.5,330],[1,300],[-1,300],[1.57,280],[-1.57,280],[2.6,300],[-2.6,300],[Math.PI,300]];
  let best=null;
  for(const [angle,distance] of tries){
    const [ux,uz]=turn(angle);
    const r=place(ux,uz,distance);
    if(!r)continue;
    if(r.fraction>=1){if(memory){memory.pos=[x,y,z];memory.a=Math.atan2(uz,ux);memory.distance=distance;}return {camera:r.camera,target};}
    if(!best||r.d>best.d)best={camera:r.camera,d:r.d,ux,uz,distance};
  }
  if(best){if(memory){memory.pos=[x,y,z];memory.a=Math.atan2(best.uz,best.ux);memory.distance=best.distance;}return {camera:best.camera,target};}
  if(memory)memory.pos=null;
  // Fully boxed in: stand just behind the owner, never overhead.
  return {camera:[x+bx*MIN_DISTANCE,y+95+CAMERA_RISE,z+bz*MIN_DISTANCE],target};
}
export const HOME_MEMORY={pos:null,a:0,distance:330};
const HOME_TYPES=['indoor-walk','leash-attach','leash-release','entry-open','entry-close'];
// Looking toward a signal must not turn the lens off the party: a signal far to the side, or one he has already passed,
// swung the aim so far that he and the dogs left the picture. The aim stays within WAIT_AIM of the line to him.
export const WAIT_AIM=Object.freeze({yaw:.3,up:.2,down:.3});
export function keepInFrame(camera,target,owner){
  const angles=p=>{const x=p[0]-camera[0],y=p[1]-camera[1],z=p[2]-camera[2];
    return {yaw:Math.atan2(z,x),pitch:Math.atan2(y,Math.hypot(x,z)),far:Math.hypot(x,z)};};
  const want=angles(target),him=angles([owner[0],owner[1]+85,owner[2]]);
  const turn=Math.atan2(Math.sin(want.yaw-him.yaw),Math.cos(want.yaw-him.yaw));
  const yaw=him.yaw+Math.max(-WAIT_AIM.yaw,Math.min(WAIT_AIM.yaw,turn));
  const pitch=Math.max(him.pitch-WAIT_AIM.down,Math.min(him.pitch+WAIT_AIM.up,want.pitch));
  if(yaw===him.yaw+turn&&pitch===want.pitch)return target;
  const far=Math.max(want.far,him.far);
  return [camera[0]+Math.cos(yaw)*far,camera[1]+Math.tan(pitch)*far,camera[2]+Math.sin(yaw)*far];
}
// Waiting at a signal the camera moves to the signal view. Switching the two views in one frame whipped the picture
// at 450-770 deg/s on the way in and out, so the change is eased over `seconds`. The signal view is kept relative to the
// owner, who walks on while the camera comes back.
export function createCrossingBlend({seconds=1.6}={}){
  let weight=0,offset=null;
  return {
    reset(){weight=0;offset=null;},
    get weight(){return weight;},
    // view: the walking view; signal: the signal view while waiting, else null. dt: seconds; snap: seeks and cuts.
    step(view,signal,position,{dt=0,snap=false}={}){
      const rel=p=>p.map((v,i)=>v-position[i]);
      if(signal)offset={camera:rel(signal.camera),target:rel(signal.target)};
      const goal=signal?1:0,max=Math.max(0,dt)/seconds;
      weight=snap?goal:weight+Math.max(-max,Math.min(max,goal-weight));
      if(!offset||weight<=0){if(!signal)offset=null;return view;}
      // The camera stands back first and tilts up to the signal after, so the dogs stay in the picture on the way.
      const e=weight*weight*(3-2*weight),mix=(a,o,k)=>a.map((v,i)=>v+(position[i]+o[i]-v)*k);
      return {...view,camera:mix(view.camera,offset.camera,e),target:mix(view.target,offset.target,e*e)};
    }
  };
}
export function journeyCamera(position,heading,mode,type,trailPosition,signalPosition,homeward=false){
  const [x,y,z]=position,dx=Math.cos(heading),dz=Math.sin(heading);
  const target=[x,y+75,z];
  if(mode==='first')return {camera:[x+dx*8,y+160,z+dz*8],target:[x+dx*100,y+160,z+dz*100]};
  if(type==='outdoor-route'&&signalPosition){
    const [sx,sy,sz]=signalPosition;
    const camera=[x-dx*650-dz*160,y+300,z-dz*650+dx*160];
    return {camera,target:[x+(sx-x)*.3,y+150+(sy-y-150)*.3,z+(sz-z)*.3]};
  }
  // Coming home: out in the corridor the corner camera sees the owner and both dogs at the open door (below); once in
  // the 玄關 the camera stands in the foyer's north part, high, looking south at the owner with the open door beside
  // him. From the dining room the 鞋櫃 (105 cm, with the 40 cm box on top) and the 鐵力士架 (200 cm) hide him.
  if(homeward&&y===0&&HOME_TYPES.includes(type)&&z>=480&&z<=700&&x>=820&&x<=945)
    return {camera:[Math.min(x+10,860),255,Math.max(470,z-135)],target:[x,y+65,z]};
  // Clipping the leash on the way out: the owner stands just east of the 鞋櫃 (105 cm, with the 40 cm box on top). From the dining
  // room at the usual 2 m the cabinet hides his hips and the box his chest, so for these two seconds the lens stands high, just
  // west of the cabinet's east end, where the lines to his head, chest and hips pass over the cabinet and the box.
  if(!homeward&&type==='leash-attach'&&y===0&&z>=480&&z<=700&&x>=820&&x<=945)
    return {camera:[800,216,600],target:[x,y+65,z]};
  // The 玄關 and the way through the front door: stand in the dining room, level with the door, so
  // the owner, the door and the leash handling are in frame and no wall slab fills the picture.
  // (The last steps out of the door, still walking east, are filmed from the same side.)
  if(y===0&&HOME_TYPES.includes(type)&&z>=480&&z<=700&&(x>=820&&x<=1010&&!(homeward&&x>945)||
    x>1010&&x<=1062&&type==='indoor-walk'&&dx>.3&&z>=540))
    return {camera:[Math.max(560,x-340),205,Math.min(612+28*Math.min(1,Math.max(0,(x-900)/45)),Math.max(580,z+45))],target:[x,y+65,z]};
  // Out on the 4F landing, in front of the door and on the way to the lift: stand in the south-east
  // corner of the landing, so the door wall is on one side and never fills the picture.
  if(y===0&&HOME_TYPES.includes(type)&&x>945&&x<1157&&z>=200&&z<=720)
    return {camera:[1110,235,700],target:[x,y+75,z]};
  if(inJourneyCabin(position,type))
    // Rear of the car on the door axis, high enough to see the owner, both dogs at their feet and the door.
    return {camera:[1310,y+230,342],target:[1175,y+80,342]};
  // Look in from the lane while crossing the gate. Keep the camera outside
  // the piers and the swinging leaves throughout the crossing.
  if(y<=-1000&&y>=-1100&&x>=-500&&x<=150&&z>=-1250&&z<=-950)
    return {camera:[-480,y+220,-1000],target:[x*.7,y+95,z]};
  if((type==='courtyard'||type==='management')&&trailPosition)
    return courtyardCamera(position,trailPosition);
  if(type==='stairs'&&trailPosition){
    const [tx,ty,tz]=trailPosition;
    // On the turns the trail point is almost on top of the owner: aim higher so the head stays in frame.
    const lift=Math.max(0,Math.min(70,(200-Math.hypot(tx-x,tz-z))*.6));
    // The stair camera follows the trail smoothly. It is only moved when it would sit inside a wall
    // (pulled in along the ray, no swing); a wall between it and the owner is faded by the player.
    const view={camera:[tx,ty+180,tz],target:[x,y+95+lift,z]};
    // Going down, the trail is far above the owner: never stand more than 250 cm above their feet, so the picture is
    // a view from behind and not a look straight down on the top of the head.
    if(view.camera[1]>y+250)view.camera[1]=y+250;
    // The 1F stair strip runs north under/beside the 2F north wall: while the owner is still on 1F, keep the
    // camera below the 2F slab so a trail point up on the landing never lifts it through that wall.
    const S1=CORE.stair1F,F2=CORE.floorHeights[1];
    if(y<F2-40&&tx>S1.x0&&tx<S1.x1+12&&tz<-20&&view.camera[1]>F2-20)view.camera[1]=F2-20;
    return solidAt(view.camera,4)?pullFromSolids(view,8,60,false):view;
  }
  // Coming home across the 1F lobby: the camera stands ahead on the path (inside the lobby) and looks back at the owner.
  if(homeward&&type==='indoor-walk'&&trailPosition&&Math.abs(y+1020)<5)
    return {camera:[trailPosition[0],y+235,trailPosition[2]],target:[x,y+85,z]};
  if(type==='outdoor-route')return {camera:[x-dx*330,y+175,z-dz*330],target};
  // Inside the 4C unit: stand behind the owner, inside the flat, pulled in along the ray or swung
  // round the owner when an interior wall is in the way (the walls are registered solids).
  if(y===0&&x<945&&HOME_TYPES.includes(type))
    return courtyardCamera(position,[x-dx*100,y,z-dz*100],c=>c[0]>25&&c[0]<935&&c[2]>15&&c[2]<675,homeward?HOME_MEMORY:null);
  let cx=x-dx*360,cz=z-dz*360;
  return {camera:[cx,y+250,cz],target};
}

export const FOYER_CAMERA_MAX_Z=612,FOYER_CAMERA_MIN_X=550;
// Frame the owner and both dogs during leash handling.
export function frameEntryParty(view,positions,{aspect=1,fov=68}={}){
  if(positions.length!==3)return view;
  const centers=positions.map(([x,y,z],i)=>[x,y+(i?25:95),z]);
  const target=[0,1,2].map(k=>centers.reduce((n,p)=>n+p[k],0)/3);
  const offset=view.camera.map((v,i)=>v-target[i]);
  const distance=Math.hypot(...offset)||1,back=offset.map(v=>v/distance);
  // Project the actor bounds onto the camera plane. Leave room above the
  // owner's head and around both dogs, including on a narrow viewport.
  const horizontal=Math.hypot(back[0],back[2])||1;
  const right=[back[2]/horizontal,0,-back[0]/horizontal];
  const up=[-back[1]*back[0]/horizontal,horizontal,-back[1]*back[2]/horizontal];
  const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  // Vertical and horizontal half-extent per unit of depth, from the real lens (with a margin), so a narrow
  // portrait window gets the width it needs instead of a landscape guess.
  const slopeV=Math.tan(fov*.38*Math.PI/180),slopeH=slopeV*Math.max(.3,aspect);
  let needed=distance;
  centers.forEach((p,i)=>{
    const delta=p.map((v,k)=>v-target[k]),radius=i?35:95;
    needed=Math.max(needed,dot(delta,back)+Math.max(Math.abs(dot(delta,up))/slopeV,Math.abs(dot(delta,right))/slopeH)+radius/Math.min(slopeV,slopeH));
  });
  const camera=target.map((v,i)=>v+back[i]*needed);
  // The 玄關 camera pulls back from the owner towards the dining room; on a narrow window that is a long way and
  // along the line it would leave the flat through the south wall (z 683) and film the wall face. Keep it inside.
  if(target[0]>800&&target[0]<1000&&target[2]>480&&target[2]<700){camera[2]=Math.min(camera[2],FOYER_CAMERA_MAX_Z);camera[0]=Math.max(camera[0],FOYER_CAMERA_MIN_X);}
  return {camera,target};
}

// On the return approach the low follow shot grazes the top of the open
// iron gate. Raise it gradually around the guard stop, never through a roof.
export function guardStopCamera(camera,owner){
  const [x,y,z]=CORE_WAYPOINTS.guardroom;
  const k=Math.max(0,1-Math.hypot(owner[0]-x,owner[2]-z)/180);
  if(!k)return camera;
  const raised=[camera[0],camera[1]+74*k*k*(3-2*k),camera[2]];
  return cameraClear(raised,[owner[0],y+88,owner[2]],4)?raised:camera;
}
