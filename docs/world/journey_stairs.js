import {coreFlights,coreLanding} from '../building_core.js';
// Stair helpers for the walking journey (pure functions of plan-cm positions).

// How far behind the owner (path cm) the follow camera stands on the stairs. Far enough that the
// dogs, which trail the owner by 70 and 140 cm, are in front of the lens instead of under it.
export const STAIR_TRAIL=340;

// Foot height on the real treads. Each flight is a ramp through the tread centres (the same line the
// owner walks, see stairRoute); the span covers first nosing .. landing edge. Returns null when (x,z)
// is not over a flight, or the flight is not within `reach` of the path height `y` (another floor).
const FLIGHTS=[0,1,2].flatMap(f=>coreFlights(f).map(a=>({...a,floor:f})));
export function treadFootY(x,z,y,reach=60){
  let best=null,gap=reach;
  for(const a of FLIGHTS){
    const c=a.axis==='z'?x:z,s=a.axis==='z'?z:x;
    if(c<a.c0||c>a.c1)continue;
    const k=a.dir*(s-a.s0)/a.tread;                 // run position in treads from the first nosing
    if(k<0||k>a.risers-1)continue;
    const h=a.y+a.rise/2+k*a.rise;
    const e=Math.abs(h-y);
    if(e<=gap){best=h;gap=e;}
  }
  return best;
}
// Half landing of a flight pair (y of its floor), for dogs standing on it.
export function landingFootY(x,z,y,reach=60){
  let best=null,gap=reach;
  for(const f of [0,1,2]){
    const l=coreLanding(f);
    if(!l||x<l.x0||x>l.x1||z<l.z0||z>l.z1)continue;
    const e=Math.abs(l.y-y);
    if(e<=gap){best=l.y;gap=e;}
  }
  return best;
}

// Re-aim a stair follow camera (the camera stays where it is) so the owner's head AND both dogs are in
// frame: the aim point is centred on all of them, but never lets the owner's head leave the picture.
// `party` is [owner, dogA, dogB] in plan cm; returns {camera,target} with the same camera and a target at
// the owner's distance. Continuous in its inputs (min/max/clamp only), so it never jerks the picture.
export function frameStairParty(view,party,{fov=68,aspect=1376/1032,share=.8}={}){
  if(!party||party.length<2)return view;
  const [owner,...dogs]=party,c=view.camera;
  const half=fov*Math.PI/360,halfW=Math.atan(Math.tan(half)*aspect);
  const angles=p=>{
    const dx=p[0]-c[0],dy=p[1]-c[1],dz=p[2]-c[2],h=Math.hypot(dx,dz);
    return {yaw:Math.atan2(dz,dx),pitch:Math.atan2(dy,h)};
  };
  const t0=angles(view.target),head=angles([owner[0],owner[1]+190,owner[2]]);
  const rel=a=>{let d=a-t0.yaw;d-=2*Math.PI*Math.round(d/(2*Math.PI));return d;};
  const pts=[head,angles([owner[0],owner[1],owner[2]]),...dogs.map(d=>angles([d[0],d[1]+25,d[2]]))];
  const pitchs=pts.map(p=>p.pitch),yaws=pts.map(p=>rel(p.yaw));
  const mp=half*share,mw=halfW*share;
  const clampAim=(lo,hi,headV,m)=>{const center=(lo+hi)/2;return Math.max(headV-m,Math.min(center,lo+m));};
  const pitch=clampAim(Math.min(...pitchs),Math.max(...pitchs),head.pitch,mp);
  // The head stays within mp of the aim on both sides; the dogs may fall off the side only if they cannot fit.
  const yawHead=rel(head.yaw);
  const yawLo=Math.min(...yaws),yawHi=Math.max(...yaws);
  let yaw=(yawLo+yawHi)/2;
  yaw=Math.max(yawHead-mw,Math.min(yawHead+mw,yaw));
  const dist=Math.hypot(...view.target.map((v,i)=>v-c[i]))||1;
  const A=t0.yaw+yaw,cp=Math.cos(pitch);
  return {camera:c,target:[c[0]+Math.cos(A)*cp*dist,c[1]+Math.sin(pitch)*dist,c[2]+Math.sin(A)*cp*dist]};
}

// Smooth the owner's heading (radians) so a 90 degree corner on a landing is a short turn, not a snap.
// Jumps (seek, scrub, a segment boundary that flips the direction by more than 150 degrees while not
// moving) pass through unsmoothed when `reset` is true.
export function createHeadingSmoother({rate=16}={}){
  let held=null;
  return {
    step(heading,dt,reset=false){
      if(!Number.isFinite(heading))return held??0;
      if(held===null||reset||!(dt>0)){held=heading;return held;}
      let d=heading-held;d-=2*Math.PI*Math.round(d/(2*Math.PI));
      held+=d*(1-Math.exp(-dt*rate));
      return held;
    },
    reset(){held=null;}
  };
}
