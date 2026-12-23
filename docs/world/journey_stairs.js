import {CORE,coreFlights,coreLanding,flightTreadTop} from '../building_core.js';
// Stair helpers for the walking journey (pure functions of plan-cm positions).

// How far behind the owner (path cm) the follow camera stands on the stairs. Far enough that the
// dogs, which trail the owner by 70 and 140 cm, are in front of the lens instead of under it.
export const STAIR_TRAIL=340;

// The way UP the stairs: the follow camera stands AHEAD of the owner on the path (on the next flight or landing),
// looking back down at the owner and the dogs coming up towards it, so the dogs trailing behind are in front of the
// lens at every hairpin. Near the top of the flight it hands over to the usual trailing camera, continuously.
export const STAIR_AHEAD=300;
export function stairCameraPoint(journey,s){
  const behind=journey.trail(STAIR_TRAIL);
  if(!s.homeward||s.type!=='stairs'||!journey.ahead)return behind;
  const seg=journey.segments[s.segment],remaining=(1-s.pathT)*seg.length;
  const t=Math.max(0,Math.min(1,remaining/STAIR_AHEAD)),w=t*t*(3-2*t);
  const front=journey.ahead(STAIR_AHEAD);
  return behind.map((v,i)=>v+(front[i]-v)*w);
}
// Coming back in from the courtyard the owner walks away from the door: a camera trailing behind would stand outside the
// building. Stand ahead instead (inside the lobby) and look back at the owner and the dogs coming in through the door.
export const LOBBY_AHEAD=300;
export function lobbyReturnPoint(journey,s){
  if(!s.homeward||s.type!=='indoor-walk'||Math.abs(s.position[1]+1020)>5||!journey.ahead)return null;
  // (the walk to the lift is a long way along the west wall: it keeps the trailing camera)
  if(journey.segments[s.segment-1]?.type!=='courtyard'||journey.segments[s.segment+1]?.type!=='stairs')return null;
  return journey.ahead(LOBBY_AHEAD);
}
// Foot height on the real treads. Each flight is a ramp through the tread centres (the same line the
// owner walks, see stairRoute); the span covers first nosing .. landing edge. Returns null when (x,z)
// is not over a flight, or the flight is not within `reach` of the path height `y` (another floor).
const FLIGHTS=[0,1,2].flatMap(f=>coreFlights(f).map(a=>({...a,floor:f})));
// A shoe lands on a discrete horizontal tread, not on the camera ramp.
export function shoeSurface(x,z,y){
  let height=null,gap=54;
  for(const flight of FLIGHTS){
    const across=flight.axis==='z'?x:z,along=flight.axis==='z'?z:x;
    const run=flight.dir*(along-flight.s0);
    if(across<flight.c0||across>flight.c1||run<0||run>=(flight.risers-1)*flight.tread)continue;
    const top=flightTreadTop?.(flight,along);
    if(Math.abs(top-y)<gap){gap=Math.abs(top-y);height=top;}
  }
  return height;
}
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
export function frameStairParty(view,party,{fov=68,aspect=1376/1032,share=.8,bottomInset=0}={}){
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
  // Reserve an angular margin for the outdoor HUD without cropping the head.
  const pitch=Math.max(head.pitch-mp,clampAim(Math.min(...pitchs),Math.max(...pitchs),head.pitch,mp)-bottomInset);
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
    // maxSpeed (rad/s) keeps a sudden new heading (a sniff, the lift, a finished leash clip) a turn, not a flip.
    step(heading,dt,reset=false,turnRate=rate,maxSpeed=Infinity){
      if(!Number.isFinite(heading))return held??0;
      if(held===null||reset||!(dt>0)){held=heading;return held;}
      let d=heading-held;d-=2*Math.PI*Math.round(d/(2*Math.PI));
      const turn=d*(1-Math.exp(-dt*turnRate)),limit=maxSpeed*dt;
      held+=Math.max(-limit,Math.min(limit,turn));
      return held;
    },
    reset(){held=null;}
  };
}

// Stairwell cutaway: the follow camera often stands behind a wall, a slab or the tower above the flight. Raise the near
// plane to just in front of the nearest of owner and dogs, so whatever lies between is not drawn. Returns the near
// distance (cm) for a camera at `camera` looking at `target`; never below `base`. Plan cm, no allocations.
export const CUT_MARGIN=90;
export function stairCutNear(camera,target,party,base=10){
  const x=target[0]-camera[0],y=target[1]-camera[1],z=target[2]-camera[2],len=Math.hypot(x,y,z);
  if(!(len>0))return base;
  let depth=Infinity;
  for(let i=0;i<party.length;i++){
    const p=party[i];
    depth=Math.min(depth,((p[0]-camera[0])*x+(p[1]+(i?30:100)-camera[1])*y+(p[2]-camera[2])*z)/len);
  }
  return Number.isFinite(depth)?Math.max(base,depth-CUT_MARGIN):base;
}

// The stairs walk (with the walk to the stair door and across the 1F lobby) is watched like the lift ride: a still side
// view from the south, looking straight north through the stairwell, with the near plane taking away whatever stands south
// of the party. The lens never turns; it sinks or rises with them, and only backs off south when they are south of the
// stairwell (the 4F landing). One cut in, one cut out.
export const STAIR_VIEW_FOV=50,STAIR_VIEW_X=1142,STAIR_VIEW_Z=143,STAIR_CUT_Z=197,STAIR_CUT_CLEAR=40;
// Far behind the stairwell nothing is drawn. It reaches past the 1F door, or the open door shows as a patch of sky.
export const STAIR_FAR_Z=-1400,STAIR_FAR_CLEAR=80;
// Off the flights the side view would show the house cut open (the flat beside the 4F landing, sky under the 1F floor), so
// the walk to and from the stairs has its own still view: on the 4F landing from just inside the stairwell looking south at
// him, and in the 1F lobby from further south looking north to the door. One clean cut where it meets the side view.
export const LANDING_EDGE_Z=300,LANDING_NEAR=245,LOBBY_TAIL=1.4;
function landingView(){
  // The near plane takes the stair door and its lattice away, so nothing stands in the foreground.
  return {camera:[1095,215,40],target:[1080,65,470],fov:STAIR_VIEW_FOV,nearCm:LANDING_NEAR};
}
// In the 1F lobby the lens stands by the west wall, level with the flight, and turns gently with him and the dogs, from the
// moment he is on the ground flight (which runs away from the side view, behind the half landing) to the door.
const LOBBY_EYE=[958,250,-40];
function lobbyView(journey,s){
  const floor=CORE.floorHeights[0],p=s.position,back=journey.trail(105);
  const aim=p.map((v,i)=>(v+back[i])/2);
  // Up the flight it rises with them and looks a little down: above the one-storey hall there is only sky.
  const height=Math.max(floor+LOBBY_EYE[1],Math.min(floor+350,aim[1]+190));
  // Fade the near cut from 10 cm to just beyond the slab lip (254 cm from the eye)
  // as the feet rise from 150 to 215 cm above the lobby floor.
  const nearCm=10+(254-10)*Math.max(0,Math.min(1,(p[1]-floor-150)/(215-150)));
  return {camera:[LOBBY_EYE[0],height,LOBBY_EYE[2]],target:[aim[0],aim[1]+60,aim[2]],fov:STAIR_VIEW_FOV,nearCm,clearDoor:true};
}
// On the ground flight: east of the lobby, cut to the lobby as the head reaches the slab on the half landing.
export const onGroundFlight=([x,y,z])=>x>=CORE.stair1F.x0&&z<CORE.stair1F.landingZ0+36&&y<=coreLanding(0).y+1;
export function stairSectionView(journey,s,aspect=4/3){
  const {segments}=journey,i=s.segment,[,y,z]=s.position;
  const beside=s.type==='indoor-walk'&&(segments[i-1]?.type==='stairs'||segments[i+1]?.type==='stairs');
  // Shutting the flat's door before the stairs, and opening it after them, he is on the landing too.
  const atDoor=s.type==='entry-close'&&segments[i+2]?.type==='stairs'||s.type==='entry-open'&&segments[i-2]?.type==='stairs';
  // Out of the 1F door the lobby view holds a moment longer: the follow camera would swing round him in the doorway.
  const leaving=s.type==='courtyard'&&segments[i-2]?.type==='stairs'&&s.time-segments[i].start<LOBBY_TAIL;
  if(leaving||beside&&y<CORE.floorHeights[1]||s.type==='stairs'&&onGroundFlight(s.position))return lobbyView(journey,s);
  if((beside||atDoor)&&z>=LANDING_EDGE_Z)return landingView();
  if(!(s.type==='stairs'||beside))return null;
  // The dogs trail him along the path: framing from the path keeps the view a smooth function of story time.
  const back=[70,105,140].map(d=>journey.trail(d));
  const half=Math.tan(STAIR_VIEW_FOV*Math.PI/360);
  // Only as wide as the stairwell, whose side walls then close the picture: no flat beside it and no sky.
  const reach=Math.max(300,400/(aspect||1))/(2*half);
  const aim=(y+back[1][1])/2+90;
  // On the 4F landing the cut stays at the stair door, whichever way they walk, so no half-cut corridor fittings hang in the
  // air; it eases off over the first metre and a half of the flight.
  const top=Math.max(0,Math.min(1,(y-CORE.floorHeights[3])/150+1));
  const south=Math.max(STAIR_VIEW_Z,z,back[0][2],back[2][2],STAIR_VIEW_Z+(LANDING_EDGE_Z-STAIR_VIEW_Z)*top);
  return {camera:[STAIR_VIEW_X,aim+110,south+reach],target:[STAIR_VIEW_X,aim,south],
    fov:STAIR_VIEW_FOV,cutZ:Math.max(STAIR_CUT_Z,south+STAIR_CUT_CLEAR),
    farZ:Math.min(STAIR_FAR_Z,Math.min(z,back[0][2],back[2][2])-STAIR_FAR_CLEAR)};
}
