// Coordinates are plan centimetres.
export function inJourneyCabin([x,y,z],type){
  return (type==='indoor-walk'||type?.startsWith('lift'))&&
    x>1157&&x<1320&&z>243&&z<351&&y>=-1020&&y<=0;
}
import {CORE,plan1FSolids} from '../building_core.js';
import {COURT} from './layers/courtyard.js';

// Registered solids the follow camera must stay out of (plan cm, absolute y).
const GRADE=CORE.entrance.grade,F1=CORE.floorHeights[0],L=CORE.lift;
const solid=(name,x0,x1,y0,y1,z0,z1)=>({name,lo:[x0,y0,z0],hi:[x1,y1,z1]});
function buildSolids(){
  const out=[
    // Office and its canopy.
    solid('office',0,425,-1065,-700,-1596,-1332),
    solid('office canopy',-35,280,-830,-785,-1560,-1332),
    // 管理室 wall and roof slab beside the guard path.
    solid('guard wall',0,220,GRADE,-805,-950,-760),
    solid('guard roof',-8,228,-805,-791,-958,-752),
    // Gate posts (the leaves swing out of the way when the party approaches).
    solid('gate post N',-103,-85,GRADE,GRADE+210,-1329,-1311),
    solid('gate post S',-103,-85,GRADE,GRADE+210,-919,-901),
    // Lobby north wall around the door, with the lintel above it.
    solid('lobby north wall W',930,CORE.entrance.doorX0,F1,F1+420,-355,-340),
    solid('lobby north wall E',CORE.entrance.doorX1,1339,F1,F1+420,-355,-340),
    solid('lobby north lintel',CORE.entrance.doorX0,CORE.entrance.doorX1,F1+230,F1+420,-355,-340),
    // Lift shaft walls (the door gap is open at z 257..337) on every floor.
    solid('shaft north',L.x0,L.x1+12,-1100,320,L.z0-12,L.z0),
    solid('shaft south',L.x0,L.x1+12,-1100,320,L.z1,L.z1+12),
    solid('shaft east',L.x1,L.x1+12,-1100,320,L.z0,L.z1),
    solid('shaft west N',L.x0-12,L.x0,-1100,320,L.z0,L.doorZ0),
    solid('shaft west S',L.x0-12,L.x0,-1100,320,L.doorZ1,L.z1),
    solid('shaft door lintel',L.x0-12,L.x0,F1+L.doorHeight,320,L.doorZ0,L.doorZ1),
    solid('shaft door lintel 4F',L.x0-12,L.x0,L.doorHeight,320,L.doorZ0,L.doorZ1)
  ];
  // The car body (back wall, side walls, ceiling) where it rests at 4F and 1F.
  const {planter:P,bench:B,awning:A}=COURT;
  for(const [x,z,yaw] of COURT.planters){
    const w=(yaw?P.wid:P.len)/2,d=(yaw?P.len:P.wid)/2;
    out.push(solid('planter',x-w,x+w,GRADE,GRADE+110,z-d,z+d));
  }
  for(const [x,z,yaw] of COURT.benches){
    const w=(yaw?B.wid:B.len)/2,d=(yaw?B.len:B.wid)/2;
    out.push(solid('bench',x-w,x+w,GRADE,GRADE+B.back,z-d,z+d));
  }
  // Translucent walkway roof, one slab per route leg (axis-aligned bounds of the rotated roof).
  COURT.route.slice(1).forEach((p,i)=>{
    const a=COURT.route[i],lo=[Math.min(a[0],p[0])-A.halfSpan,Math.min(a[1],p[1])-A.halfSpan],
      hi=[Math.max(a[0],p[0])+A.halfSpan,Math.max(a[1],p[1])+A.halfSpan];
    out.push({name:'walkway roof',lo:[lo[0],GRADE+A.roofY,lo[1]],hi:[hi[0],GRADE+A.roofY+A.roofThick+2,hi[1]],roof:true,leg:[a,p]});
  });
  // 1F rooms (heights are relative to the 1F floor).
  for(const r of plan1FSolids())out.push(solid('1F room '+r.kind,r.x0,r.x1,F1+r.h0,F1+r.h1,r.z0,r.z1));
  return out;
}
export const SOLIDS=buildSolids();
// The car body (back wall, side walls, ceiling) where it rests at 4F and 1F. While the party is
// riding in it the car moves with them and its walls are not obstacles, so these only count outside.
export const CAR_SOLIDS=[0,CORE.floorHeights[0]].flatMap(f=>[
  solid('car back wall',1310,1317,f,f+246,243,351),solid('car side wall N',1177,1317,f,f+240,243,249),
  solid('car side wall S',1177,1317,f,f+240,345,351),solid('car ceiling',1177,1317,f,f+246,243,351)].map((c,i)=>
    i===3?{...c,lo:[c.lo[0],f+240,c.lo[2]]}:c));
const ALL_SOLIDS=[...SOLIDS,...CAR_SOLIDS];
// Solids that apply for a look-at point: everything, except the car while the owner is in it.
export function solidsAround(target){
  const inCar=target[0]>1157&&target[0]<1320&&target[2]>243&&target[2]<351&&target[1]>=-1020&&target[1]<=320;
  return inCar?SOLIDS:ALL_SOLIDS;
}

// Distance of a point to a 2D segment (used to keep the rotated roof test tight).
function segmentDistance([px,pz],[ax,az],[bx,bz]){
  const dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz,t=l2?Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/l2)):0;
  return Math.hypot(px-(ax+dx*t),pz-(az+dz*t));
}
function inside(p,s,margin){
  for(let i=0;i<3;i++)if(p[i]<=s.lo[i]-margin||p[i]>=s.hi[i]+margin)return false;
  if(s.roof)return segmentDistance([p[0],p[2]],...s.leg)<=COURT.awning.halfSpan+10;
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
  if(s.roof){
    // Reject a hit whose entry point is beyond the real (rotated) roof footprint.
    const at=[0,1,2].map(i=>a[i]+(b[i]-a[i])*enter);
    if(segmentDistance([at[0],at[2]],...s.leg)>COURT.awning.halfSpan+10)return 1;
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

// Follow camera in the courtyard / 管理室 stages: stays behind the owner at a normal follow
// height. Candidate spots are tried in order; each is pulled in along its own ray (keeping the
// height-to-distance ratio, so it never ends up overhead) and rejected when it would have to get
// closer than MIN_DISTANCE.
// Pull a camera in along its owner-to-camera ray so it never sits inside, or looks through, a
// registered solid (walls of the lobby, lift shaft, rooms, planters ...). Solids that contain the
// owner's own look-at point are ignored, so standing in a doorway cannot collapse the camera.
export function pullFromSolids(view,margin=8,keep=170){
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
  if(along>=Math.min(keep,len))return at(along/len);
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
export function courtyardCamera(position,trail){
  const [x,y,z]=position,target=[x,y+95,z];
  let bx=trail?trail[0]-x:0,bz=trail?trail[2]-z:0;
  const bl=Math.hypot(bx,bz);
  if(bl<1e-6){bx=1;bz=0;}else{bx/=bl;bz/=bl;}
  const turn=(a)=>[bx*Math.cos(a)-bz*Math.sin(a),bx*Math.sin(a)+bz*Math.cos(a)];
  // [angle from straight behind, distance]
  const tries=[[0,330],[.5,330],[-.5,330],[1,300],[-1,300],[1.57,280],[-1.57,280],[2.6,300],[-2.6,300],[Math.PI,300]];
  let best=null;
  for(const [angle,distance] of tries){
    const [ux,uz]=turn(angle);
    const desired=[x+ux*distance,y+95+CAMERA_RISE+distance*.06,z+uz*distance];
    const hit=firstHit(target,desired,14);
    const fraction=hit<1?hit-14/distance:1;
    if(fraction*distance<MIN_DISTANCE)continue;
    const camera=desired.map((v,i)=>target[i]+(v-target[i])*Math.min(1,fraction));
    if(solidAt(camera,6))continue;
    if(fraction>=1)return {camera,target};
    if(!best||fraction*distance>best.d)best={camera,d:fraction*distance};
  }
  if(best)return {camera:best.camera,target};
  // Fully boxed in: stand just behind the owner, never overhead.
  return {camera:[x+bx*MIN_DISTANCE,y+95+CAMERA_RISE,z+bz*MIN_DISTANCE],target};
}
export function journeyCamera(position,heading,mode,type,trailPosition,signalPosition){
  const [x,y,z]=position,dx=Math.cos(heading),dz=Math.sin(heading);
  const target=[x,y+75,z];
  if(mode==='first')return {camera:[x+dx*8,y+160,z+dz*8],target:[x+dx*100,y+160,z+dz*100]};
  if(mode==='wide')return {camera:[x-dx*3000,y+4000,z-dz*3000],target};
  if(type==='outdoor-route'&&signalPosition){
    const [sx,sy,sz]=signalPosition;
    return {camera:[x-dx*650-dz*160,y+300,z-dz*650+dx*160],
      target:[x+(sx-x)*.3,y+150+(sy-y-150)*.3,z+(sz-z)*.3]};
  }
  // Keep the foyer camera on the living-room side of the entry wall.
  if(y===0&&x>=820&&x<=1005&&z>=530&&z<=660&&
    ['indoor-walk','leash-attach','leash-release','entry-open','entry-close'].includes(type))
    return {camera:[920,250,420],target:[x,y+65,z]};
  if(inJourneyCabin(position,type))
    // Rear of the car on the door axis, high enough to see the owner, both dogs at their feet and the door.
    return {camera:[1310,y+230,297],target:[1175,y+80,297]};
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
    return {camera:[tx,ty+180,tz],target:[x,y+95+lift,z]};
  }
  if(type==='outdoor-route')return {camera:[x-dx*330,y+175,z-dz*330],target};
  let cx=x-dx*360,cz=z-dz*360;
  if(y===0&&x>=660&&z<380){
    cx=Math.max(675,Math.min(920,cx));cz=Math.max(25,Math.min(350,cz));
    if(Math.hypot(cx-x,cz-z)<260){cx=Math.max(675,x-100);cz=Math.max(25,z-285);}
  }
  return {camera:[cx,y+250,cz],target};
}

// Frame the owner and both dogs during leash handling.
export function frameEntryParty(view,positions){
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
  const slope=Math.tan(26*Math.PI/180);
  let needed=distance;
  centers.forEach((p,i)=>{
    const delta=p.map((v,k)=>v-target[k]),radius=i?35:95;
    needed=Math.max(needed,dot(delta,back)+Math.max(Math.abs(dot(delta,up)),Math.abs(dot(delta,right)))/slope+radius/slope);
  });
  return {camera:target.map((v,i)=>v+back[i]*needed),target};
}
