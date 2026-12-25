import {pullFromSolids} from './journey_view.js';
import {treadFootY} from './journey_stairs.js';
import {pushOutOf} from './journey_colliders.js';
// Indoor dog placement for the walking journey. Everything is a pure function of
// the journey sample (plan centimetres), so seeking and replay stay deterministic.
// Open rooms: the dogs walk side by side behind the owner. Doors, corridors, the
// lift lobby and the stairs: single file, both dogs behind the owner on the path
// (so on stairs they stand on the stair surface). In the lift car the owner faces
// the door and the dogs sit left and right of the owner, just behind his heels.
// Blends between the layouts are smooth weights, never switches.
export const MIN_GAP=48;           // cm, dog-dog and dog-owner (>= 0.45 m)
const OPEN_BACK=85,OPEN_SIDE=75;   // open-room formation
const FILE_NEAR=70,FILE_FAR=165;   // single-file trail distances: a dog is about 60 long, so 70 apart met nose to tail on the turns
const CABIN_SPOT=[34,35];          // [x offset, half spread] relative to the owner in the car: beside and just behind him, so the rear camera sees both
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;

// Cramped places [x0,x1,z0,z1] in plan cm, each on a floor height (null = any).
// The soft margin eases the formation in before the owner arrives.
export const NARROW_ZONES=[
  {y:0,x0:880,x1:1080,z0:480,z1:680},      // 4F 玄關 and the way to the front door
  {y:0,x0:945,x1:1160,z0:150,z1:739},      // 4F 梯廳
  {y:-1020,x0:930,x1:1160,z0:-380,z1:520}, // 1F 門廳 / 梯廳 (the route hugs its west wall)
  {y:-1020,x0:1157,x1:1339,z0:-345,z1:100},// 1F stair strip
  {y:-1020,x0:1030,x1:1160,z0:-40,z1:90},  // 1F stair west end
  {y:null,x0:1157,x1:1339,z0:212,z1:427},  // lift car and its threshold
  {y:-1065,x0:-200,x1:20,z0:-1230,z1:-1000}// front gate
];
const SOFT=100;
export function narrowAmount(x,y,z,type=''){
  if(type==='stairs'||type==='door'||type==='gate'||type.startsWith('lift'))return 1;
  let n=0;
  for(const q of NARROW_ZONES){
    if(q.y!==null&&Math.abs(y-q.y)>160)continue;
    const d=Math.hypot(Math.max(q.x0-x,0,x-q.x1),Math.max(q.z0-z,0,z-q.z1));
    n=Math.max(n,1-smooth(d/SOFT));
  }
  return n;
}

// Returns [{position:[x,y,z],heading,narrow}] for the two dogs (heading in radians, atan2(dz,dx)).
export function indoorTargets({segments,sample:s,trail}){
  const [x,y,z]=s.position,seg=s.segment,type=s.type;
  // The ride this segment belongs to: the lift trip out, or the one home.
  let liftIdx=-1;
  segments.forEach((v,i)=>{if(v.type==='lift'&&(liftIdx<0||Math.abs(i-seg)<Math.abs(liftIdx-seg)))liftIdx=i;});
  const outIdx=segments.findIndex(v=>v.type==='outdoor-route');
  const reverse=!!s.returning&&seg<outIdx;
  // Segments around the lift keep the dogs in single file.
  const nearLift=liftIdx>=0&&seg>=liftIdx-3&&seg<=liftIdx+3;
  const n=nearLift?1:narrowAmount(x,y,z,type);
  const onStairs=type==='stairs';
  // Cabin weight: 0 outside, 1 inside; the first door close tucks the dogs in.
  let cabin=0;
  if(liftIdx>=0){
    if(type==='lift'||(type==='lift-open'&&seg>liftIdx))cabin=1;
    else if(type==='lift-close'&&seg<liftIdx)cabin=smooth(s.t/.5);
  }
  const spots=[-1,1].map(k=>[x+CABIN_SPOT[0],y,z+k*CABIN_SPOT[1]]);
  // The landing is only 77 cm beyond the doors. A 140 cm single-file
  // trail would strand the second dog in the car. Keep both abreast through
  // the threshold until the owner's path has cleared the landing.
  const exiting=!reverse&&liftIdx>=0&&seg>=liftIdx+2&&seg<=liftIdx+4;
  const landing=exiting?segments[liftIdx+2].points.at(-1):null;
  const leaving=exiting&&seg===liftIdx+2;
  const out=[0,1].map(i=>{
    const d=i?mix(OPEN_BACK,FILE_FAR,n):mix(OPEN_BACK,FILE_NEAR,n);
    const side=(i?1:-1)*OPEN_SIDE*(1-n);
    // At a turn-around the path can double back onto the owner.
    let p=trail(d);
    for(let extra=0;extra<150&&Math.hypot(p[0]-x,p[2]-z)<MIN_GAP+8;extra+=6)p=trail(d+extra);
    // Local path direction at the dog (ahead = towards the owner).
    const ahead=trail(Math.max(0,d-14));
    const back=trail(d+14);
    let hx=ahead[0]-back[0],hz=ahead[2]-back[2];
    if(Math.hypot(hx,hz)<.5){hx=s.direction[0];hz=s.direction[2];if(reverse){hx=-hx;hz=-hz;}}
    const heading=Math.atan2(hz,hx);
    let px=p[0]-Math.sin(heading)*side,pz=p[2]+Math.cos(heading)*side,py=p[1];
    // The trail skips the lift ride, so its height can belong to another floor.
    if(!onStairs&&Math.abs(py-y)>120)py=y;
    if(onStairs&&Math.abs(py-y)>120)py=y;
    if(exiting){
      const spread=i?1:-1;
      const release=seg===liftIdx+4?smooth(s.pathT*segments[seg].length/145):0;
      const offset=leaving?smooth(s.pathT*3):1;
      px=mix((leaving?x:landing[0])+mix(CABIN_SPOT[0],45,offset),Math.min(px,landing[0]+48),release);
      pz=mix(landing[2]+spread*mix(CABIN_SPOT[1],25,offset),pz,release);
      py=y;
    }
    if(cabin>0){px=mix(px,spots[i][0],cabin);pz=mix(pz,spots[i][2],cabin);py=mix(py,y,cabin);}
    return {position:[px,py,pz],heading:cabin>.5||leaving?Math.PI:heading,narrow:n};
  });
  return out;
}

// Height of the stair ramp or turn landing under a point (core navigation plan), or null when
// the point is not on a stair or no stair surface lies within `reach` of the path height `y`.
export function stairSurfaceY(plan,x,z,y,reach=60){
  let best=null,gap=reach;
  for(const q of plan?.surfaces??[]){
    if(q.kind!=='stairs'&&q.kind!=='turn'&&q.kind!=='landing')continue;
    if(x<q.x0||x>q.x1||z<q.z0||z>q.z1)continue;
    const h=q.height(x,z),e=Math.abs(h-y);
    if(e<=gap){best=h;gap=e;}
  }
  return best;
}

// Follow-camera keep-in boxes for the tower (4F lobby/lift and 1F lobby/lift), plan cm. The follow
// camera sits ~3.6 m behind the owner, which in the narrow lobbies is inside a wall, behind the
// lift shaft or outside the building: the screen is then one flat wall colour. Shortening the
// camera ray keeps it inside the tower, in front of those walls.
export const CAMERA_BOXES=[
  {y:0,x0:960,x1:1305,z0:-30,z1:690},
  {y:-1020,x0:835,x1:1305,z0:-330,z1:690}
];
// While waiting at a lift door (4F or 1F) the follow camera stands in the lobby, south-west of the
// owner, so the car door and the owner are both in frame instead of a shaft wall filling the screen.
export function liftLobbyCamera(view,owner,type){
  const [x,y,z]=owner;
  if(!['lift-call','lift-open','lift-close'].includes(type))return view;
  if(Math.abs(x-1080)>60||Math.abs(z-342)>60||(Math.abs(y)>20&&Math.abs(y+1020)>20))return view;
  return {target:view.target,camera:[995,y+230,430]};
}
// The north edge is strict: once the owner is out in the courtyard the courtyard camera (which
// does its own wall/planter checks) is authoritative, otherwise this clamp squeezes it overhead.
function clampToBoxes(view,owner,min=110){
  const [ox,oy,oz]=owner,[tx,ty,tz]=view.target,c=view.camera;
  const box=CAMERA_BOXES.find(q=>Math.abs(oy-q.y)<160&&ox>=q.x0-40&&ox<=q.x1+40&&oz>=q.z0&&oz<=q.z1+40);
  if(!box||Math.abs(c[1]-ty)>2000)return view;
  // The foyer camera stands in the dining room on purpose (level with the front door): not a tower camera.
  if(Math.abs(oy)<20&&c[0]<950&&ox<=1070&&oz>=480)return view;
  const inside=(x,z)=>x>=box.x0&&x<=box.x1&&z>=box.z0&&z<=box.z1;
  if(inside(c[0],c[2]))return view;
  // Pull the camera back along the owner-to-camera ray until it is inside the box.
  const dx=c[0]-tx,dz=c[2]-tz,len=Math.hypot(dx,dz)||1;
  let lo=0,hi=1;
  for(let i=0;i<24;i++){const m=(lo+hi)/2;if(inside(tx+dx*m,tz+dz*m))lo=m;else hi=m;}
  const k=Math.max(lo,Math.min(1,min/len));
  const camera=[Math.max(box.x0,Math.min(box.x1,tx+dx*k)),c[1],Math.max(box.z0,Math.min(box.z1,tz+dz*k))];
  return {target:view.target,camera};
}

// Keep-in boxes first, then the registered walls: a camera is never inside or behind a solid.
export function clampTowerCamera(view,owner,min=110){return pullFromSolids(clampToBoxes(view,owner,min));}

// Final pass: minimum gaps between the dogs and from the owner (small symmetric nudges).
// A loose dog keeps its body (about 27 cm fore and aft of its centre) off the owner's legs.
export const LOOSE_GAP=54;
export function roundOwner(x,z,owner){
  const dx=x-owner[0],dz=z-owner[2],d=Math.hypot(dx,dz);
  return d>=LOOSE_GAP||d<1e-6?[x,z]:[owner[0]+dx/d*LOOSE_GAP,owner[2]+dz/d*LOOSE_GAP];
}
// Speed (cm/s) of a dog taken on the leash, until it is at its place beside him.
export const CLIPPED_PACE=200;
function keepApart(a,b,owner){
  for(let k=0;k<4;k++){
    let dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz);
    if(d<MIN_GAP){const u=d>1e-6?[dx/d,dz/d]:[0,1],m=(MIN_GAP-d)/2;
      a[0]-=u[0]*m;a[2]-=u[1]*m;b[0]+=u[0]*m;b[2]+=u[1]*m;}
    for(const q of [a,b]){
      dx=q[0]-owner[0];dz=q[2]-owner[2];d=Math.hypot(dx,dz);
      if(d<MIN_GAP){const u=d>1e-6?[dx/d,dz/d]:[0,1];q[0]=owner[0]+u[0]*MIN_GAP;q[2]=owner[2]+u[1]*MIN_GAP;}
    }
  }
}

// Stateful placer: eases each dog towards its target (rate + speed cap, so layouts blend
// instead of snapping), snaps only when the journey was seeked. `plan` is nav.plan (optional).
// On the walk by the stairs a dog never goes faster than a trot, and on the flights it keeps to the owner's path (no easing
// across the hairpins) and rises to a tread before its paws reach it.
export const STAIR_WALK_TROT=215,STAIR_WALK_RUN=190;
const PAW_AHEAD=14;
const LEAF_ROOM=9;   // cm
export function createIndoorDogs({plan=null,rate=20,cap=320,blockers=null}={}){
  let pos=null,lastTime=null;
  function step({segments,sample:s,trail,dt=1/60,held=null}){
    const targets=indoorTargets({segments,sample:s,trail});
    const jumped=lastTime===null||s.time<lastTime-1e-6||s.time-lastTime>.4;
    lastTime=s.time;
    const trot=segments.some(v=>v.type==='stairs');
    const k=trot&&s.type==='stairs'?1:1-Math.exp(-Math.max(0,dt)*rate),lim=(trot?STAIR_WALK_RUN:cap)*Math.max(0,dt);
    const was=!jumped&&pos?pos.map(p=>p.slice()):null;
    if(jumped||!pos)pos=targets.map(t=>[t.position[0],null,t.position[2]]);
    else pos.forEach((p,i)=>{
      const t=targets[i].position,dx=t[0]-p[0],dz=t[2]-p[2],d=Math.hypot(dx,dz);
      // Eased, with a top speed (vector cap), so a dog never snaps to its new spot.
      // Just off the loose choreography: trot over from where it stood, never dash.
      if(p.catching&&d<10)p.catching=false;
      const f=d>1e-9?Math.min(d*k,p.catching?CLIPPED_PACE*Math.max(0,dt):lim)/d:0;
      p[0]+=dx*f;p[2]+=dz*f;
    });
    // A loose dog is where the choreography has it (journey_entry.js); the leashed walk starts from there.
    held?.forEach((h,i)=>{if(h.free){pos[i][0]=h.position[0];pos[i][1]=h.position[1];pos[i][2]=h.position[2];pos[i].catching=true;}});
    keepApart(pos[0],pos[1],s.position);
    // Never through a planter, post, wall or shut door: slide along it (`blockers` = the current collider list, plan cm).
    let solid=typeof blockers==='function'?blockers(s):blockers;
    // The open lobby door leaf is given more room than it takes: a dog trots past its free end, and the top speed below
    // can leave a late push unfinished.
    if(solid)solid=solid.map(b=>b.name==='lobby door leaf (open)'?{...b,lo:[b.lo[0]-LEAF_ROOM,b.lo[1],b.lo[2]-LEAF_ROOM],hi:[b.hi[0]+LEAF_ROOM,b.hi[1],b.hi[2]+LEAF_ROOM]}:b);
    if(solid)pos.forEach((p,k)=>pushOutOf(p,27,45,solid,targets[k].position[1]));
    // The nudges above are not allowed to make a dog sprint either.
    const ran=[0,0];
    if(trot&&was)pos.forEach((p,i)=>{
      const dx=p[0]-was[i][0],dz=p[2]-was[i][2],d=Math.hypot(dx,dz),f=d>lim?lim/d:1;
      p[0]=was[i][0]+dx*f;p[2]=was[i][2]+dz*f;ran[i]=d*f;
    });
    // Heights: the stair surface where the dog is on a stair, else the path height; eased so
    // stepping on or off a stair never pops.
    const ky=1-Math.exp(-Math.max(0,dt)*20),limY=220*Math.max(0,dt);
    const out=pos.map((p,i)=>{
      // The real flights come first (the navigation plan's upper flights end one tread short, which left the dog a tread above the steps).
      let want=treadFootY(p[0],p[2],targets[i].position[1])??stairSurfaceY(plan,p[0],p[2],targets[i].position[1])??targets[i].position[1];
      if(trot){
        const h=targets[i].heading,next=treadFootY(p[0]+Math.cos(h)*PAW_AHEAD,p[2]+Math.sin(h)*PAW_AHEAD,want,30);
        if(next!==null&&next>want)want=next;
      }
      // What is left of a trot after the ground covered this frame.
      const rise=trot?Math.max(60*Math.max(0,dt),Math.sqrt(Math.max(0,(STAIR_WALK_TROT*dt)**2-ran[i]**2))):limY;
      p[1]=jumped||p[1]===undefined||p[1]===null?want:p[1]+clamp((want-p[1])*(trot?1:ky),-rise,rise);
      return [p[0],p[1],p[2]];
    });
    return out.map((p,i)=>({position:p,heading:targets[i].heading,narrow:targets[i].narrow}));
  }
  return {step,reset(){pos=null;lastTime=null;}};
}
