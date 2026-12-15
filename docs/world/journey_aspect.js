// Aspect-aware final framing for the follow camera inside the building (4F flat and lobby, lift lobbies, cabin,
// stairwell, 1F lobby, 管理室, courtyard, gate). Every stage camera is placed for a landscape window; here the real
// lens (vertical fov + window aspect) decides how far back the camera must stand so the owner's head and the dogs
// are in frame, and the camera is kept CLEARANCE cm away from every solid and with a free sight line to the head.
import {solidsAround,solidAt,firstHit,FOYER_FURNITURE,CAMERA_FURNITURE,SLIDING_DOORS} from './journey_view.js';
import {FADE_SOLID,segmentHitsBox} from './journey_occlusion.js';

// Registered solids around a point plus the sliding doors (lens-only walls).
// Tall furniture (the 內建櫃 with its lattice and frosted doors, 冰箱, 鐵力士架) is a wall for the lens too: a camera inside or hard
// against it films the cabinet's frames, not the owner.
const TALL=CAMERA_FURNITURE.filter(b=>b.hi[1]>=150);
const camSolidsRaw=p=>[...solidsAround(p),...SLIDING_DOORS.filter(d=>p[0]>d.lo[0]-450&&p[0]<d.hi[0]+450&&Math.abs(p[2]-d.lo[2])<450),
  ...TALL.filter(b=>p[0]>b.lo[0]-450&&p[0]<b.hi[0]+450&&p[2]>b.lo[2]-450&&p[2]<b.hi[2]+450)];
// One-entry cache (the framing asks three times per frame for the same owner).
let camKey='',camList=null;
const camSolids=p=>{const k=Math.round(p[0]/10)+','+Math.round(p[1]/10)+','+Math.round(p[2]/10);if(k!==camKey){camKey=k;camList=camSolidsRaw(p);}return camList;};
export const CLEARANCE=63,HEAD=170,CROWN=190,HIPS=85,MAX_PULL=220,STEP=10;
const fades=n=>FADE_SOLID.test(n)||/^stairwell wall/.test(n);
export function boxDistance(c,s){return Math.hypot(...[0,1,2].map(i=>Math.max(s.lo[i]-c[i],0,c[i]-s.hi[i])));}

// Screen position test of one point for a camera looking at `target` (vertical fov in degrees).
// Share of the window height the journey panel covers at the bottom (measured on 1376x1032, 800x1050, 390x844).
export const hudBottom=aspect=>aspect>=1.2?.16:aspect>=.7?.17:.3;
export function onScreen(camera,target,p,{fov=68,aspect=1,margin=1,hud=0}={}){
  const f=target.map((v,i)=>v-camera[i]),fl=Math.hypot(...f)||1,fw=f.map(v=>v/fl);
  const r0=[-fw[2],0,fw[0]],rl=Math.hypot(...r0)||1,r=r0.map(v=>v/rl);
  const u=[r[1]*fw[2]-r[2]*fw[1],r[2]*fw[0]-r[0]*fw[2],r[0]*fw[1]-r[1]*fw[0]],tan=Math.tan(fov*Math.PI/360);
  const d=p.map((v,i)=>v-camera[i]),depth=d[0]*fw[0]+d[1]*fw[1]+d[2]*fw[2];
  if(depth<20)return false;
  return Math.abs((d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*tan*aspect))<=margin&&((d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*tan))<=margin&&-((d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*tan))<=margin-2*hud*margin;
}

// The aim (the stage target first, then lower/higher points over the owner) from which the head and a dog are both above the
// journey panel. null when no aim shows both.
const AIMS=[110,90,75,60,40,25,0];
export function aimShowingParty(camera,target,owner,dogs,{fov,aspect,margin=.92}){
  const head=[owner[0],owner[1]+HEAD,owner[2]],hud=hudBottom(aspect);
  const aims=[target,...AIMS.map(dy=>[owner[0],owner[1]+dy,owner[2]])].filter(Boolean);
  for(const aim of aims){
    if(!onScreen(camera,aim,head,{fov,aspect,margin,hud}))continue;
    if(!dogs.length||dogs.some(d=>onScreen(camera,aim,d,{fov,aspect,margin,hud})))return aim;
  }
  return null;
}
// Furniture between the lens and the owner's head or chest (the 鞋櫃, 白色收納箱 and 鐵力士架 of the 玄關). The runtime fade
// takes a moment (it samples every 80 ms of real time, and at 20x a whole stage lasts a tenth of a second) and a faded cabinet
// is still a grey ghost in front of the owner, so the framing keeps a clear line instead of relying on it.
export const LEAD_MARGIN=30,FURNITURE_CLEARANCE=55;
// Only the 玄關 end of the flat has furniture that can stand between the camera and the owner; elsewhere nothing changes.
// Once the owner is on his way through the door (x 925 and beyond) the lens follows him there; it no longer chases the dogs behind him.
export const DOOR_WALK_X=918;
export const inEntryZone=([x,,z])=>x>=820&&x<=960&&z>=470&&z<=700;
export function furnitureHides(camera,owner,boxes=FOYER_FURNITURE,margin=3,hips=false){
  if(!owner||!inEntryZone(owner))return false;
  // head and chest (the torso) must stay visible
  for(const b of boxes){
    if(Math.abs((b.lo[0]+b.hi[0])/2-owner[0])>260||Math.abs((b.lo[2]+b.hi[2])/2-owner[2])>260)continue;
    if(segmentHitsBox(camera,[owner[0],owner[1]+HEAD,owner[2]],b,2,24,margin)||
       segmentHitsBox(camera,[owner[0],owner[1]+110,owner[2]],b,2,24,margin))return true;
    // ...and the hips, behind a tall piece (the 鞋櫃 105, the box on it, the 鐵力士架): a head over a cabinet is not a person.
    if(hips&&b.hi[1]-b.lo[1]>80&&segmentHitsBox(camera,[owner[0],owner[1]+HIPS,owner[2]],b,2,24,margin))return true;
  }
  return false;
}
// Candidate offsets from the stage camera, nearest first (built once). The search is capped: it runs only while the sight line
// is blocked and reuses the previous pick while that is still good, so the average per-frame cost stays tiny.
const OFFSETS=(()=>{
  const list=[];
  for(let dx=-330;dx<=330;dx+=20)for(let dz=-240;dz<=240;dz+=20)for(const dy of [0,40,-30])list.push([dx,dy,dz]);
  return list.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b)).slice(0,2600);
})();
// Standing furniture of the whole flat a lens must keep clear of (a camera 15 cm from the 內建櫃 films a wall of lattice).
const clearOfFurniture=c=>CAMERA_FURNITURE.every(b=>boxDistance(c,b)>=FURNITURE_CLEARANCE);
let lastPick=null,failKey='',searchStats={calls:0,scans:0,reused:0};
export const relocationStats=()=>searchStats;
export function resetRelocation(){lastPick=null;}
export function relocateForFurniture(camera,{owner,list,target,fov,aspect,boxes=FOYER_FURNITURE,dogs=[],hips=false}){
  searchStats.calls++;
  // Act a little before the cabinet edge really crosses the line (margin), so the move is a glide and not a cut.
  const head=[owner[0],owner[1]+HEAD,owner[2]],hud=hudBottom(aspect),t=[owner[0],owner[1]+75,owner[2]];
  // Also act when the lens cannot see a dog above the journey panel (a camera standing behind the dogs looks past them).
  const dogOff=dogs.length>0&&inEntryZone(owner)&&owner[0]<DOOR_WALK_X&&!aimShowingParty(camera,target,owner,dogs,{fov,aspect});
  if(!dogOff&&!furnitureHides(camera,owner,boxes,LEAD_MARGIN,hips)){lastPick=null;failKey='';return camera;}
  // A search that found nothing is not repeated for the same frame state (the next frame looks the same).
  const key=[...owner,...camera,...dogs.flat()].map(v=>Math.round(v/8)).join();
  if(key===failKey)return camera;
  const good=(c,margin,needDog)=>{
    const d=Math.hypot(c[0]-owner[0],c[2]-owner[2]);
    // Inside the flat (west of the front wall) and at a sensible distance and height.
    if(d<100||d>520||c[1]>262||c[1]<150||c[0]>942||c[2]<440||c[2]>670)return false;
    if(furnitureHides(c,owner,boxes,margin,hips))return false;
    if(!clearOfFurniture(c))return false;
    if(solidAt(c,0,list)||list.some(s=>boxDistance(c,s)<CLEARANCE-1))return false;
    // A fading wall may stand between: the owner is then only seen through the fade, so prefer a plainly clear line.
    if(list.some(s=>firstHit(c,head,6,[s])<1))return false;
    if(!onScreen(c,t,head,{fov,aspect,margin:.92,hud}))return false;
    if(!onScreen(c,t,[owner[0],owner[1]+CROWN,owner[2]],{fov,aspect,margin:.97,hud:0}))return false;
    if(needDog&&!aimShowingParty(c,t,owner,dogs,{fov,aspect}))return false;
    return true;
  };
  // The previous pick, while it still sees the owner and is not far from the stage camera: no new search, and a steady lens.
  if(lastPick&&Math.hypot(lastPick[0]-camera[0],lastPick[2]-camera[2])<420&&good(lastPick,3,dogs.length>0&&!dogOff)){searchStats.reused++;return lastPick;}
  searchStats.scans++;
  const cands=OFFSETS.map(o=>[camera[0]+o[0],Math.max(150,Math.min(262,camera[1]+o[1])),camera[2]+o[2]]);
  // Prefer a spot that also shows a dog above the journey panel, then any clear spot.
  const passes=dogs.length?[[LEAD_MARGIN,true],[3,true],[LEAD_MARGIN,false],[3,false]]:[[LEAD_MARGIN,false],[3,false]];
  for(const [margin,needDog] of passes)for(const c of cands)if(good(c,margin,needDog)){lastPick=c;return c;}
  failKey=key;
  return camera;
}


// The lift stages on a narrow screen (390x844): the party waits for the lift in a small lobby, the dogs stand between the owner
// and the stage camera (or behind it), and the journey panel covers the bottom 30% of the window, so no dog is above it. Search a
// nearby lens that keeps the head and chest and puts a dog above the panel: higher and further back first (a more top-down view).
export const isLiftStage=type=>type==='lift-call'||type==='lift-open';
const LIFT_OFFSETS=(()=>{
  const l=[];
  for(let dx=-300;dx<=300;dx+=25)for(let dz=-300;dz<=300;dz+=25)for(const dy of [0,35,70,-35])l.push([dx,dy,dz]);
  return l.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
})();
let liftPick=null,liftFail='';
export function resetLiftRelocation(){liftPick=null;liftFail='';}
export function relocateForLiftDogs(camera,{owner,list,target,fov,aspect,dogs=[]}){
  if(!dogs.length||aspect>=.7)return camera;
  if(aimShowingParty(camera,target,owner,dogs,{fov,aspect}))return camera;
  const key=[...owner,...camera,...dogs.flat()].map(v=>Math.round(v/8)).join();
  if(key===liftFail)return camera;
  const head=[owner[0],owner[1]+HEAD,owner[2]],t=[owner[0],owner[1]+75,owner[2]],hud=hudBottom(aspect);
  const good=(c,clear)=>{
    const rel=c[1]-owner[1];
    if(rel<150||rel>262)return false;
    if(solidAt(c,0,list)||list.some(s=>boxDistance(c,s)<clear))return false;
    if(list.some(s=>!fades(s.name)&&firstHit(c,head,6,[s])<1))return false;
    if(!onScreen(c,t,head,{fov,aspect,margin:.92,hud}))return false;
    return !!aimShowingParty(c,t,owner,dogs,{fov,aspect});
  };
  // 60 cm clearance where the lobby allows it, otherwise the smaller clearance the cabin allows.
  const passes=[CLEARANCE-1,45,30];
  if(liftPick&&Math.hypot(liftPick[0]-camera[0],liftPick[2]-camera[2])<420&&passes.some(c=>good(liftPick,c)))return liftPick;
  for(const clear of passes)for(const o of LIFT_OFFSETS){
    const c=[camera[0]+o[0],Math.max(owner[1]+150,Math.min(owner[1]+262,camera[1]+o[1])),camera[2]+o[2]];
    if(good(c,clear)){liftPick=c;return c;}
  }
  liftFail=key;
  return camera;
}

// The 1F lobby walk: the corridor is narrow, so a lens that has to stay clear of the walls ends up close to the owner and high,
// and the picture looks straight down on the head. Lower the lens (same spot on the floor plan, so nothing new can be in the
// way) until the pitch is at most MAX_PITCH degrees; no search, so the lens moves continuously with the stage camera.
export const MAX_PITCH=46,MIN_LENS=140;
export const inLobbyWalk=(owner,type)=>type==='indoor-walk'&&Math.abs(owner[1]+1020)<5&&owner[0]>800&&owner[0]<1345&&owner[2]>-420&&owner[2]<740;
export const pitchOf=(c,t)=>Math.atan2(c[1]-t[1],Math.hypot(c[0]-t[0],c[2]-t[2]))*180/Math.PI;
export function capPitch(camera,{owner,list,target,fov=68,aspect=1}){
  if(pitchOf(camera,target)<=MAX_PITCH)return camera;
  const h=Math.hypot(camera[0]-target[0],camera[2]-target[2]);
  const y=Math.max(owner[1]+MIN_LENS,target[1]+Math.tan(MAX_PITCH*Math.PI/180)*h);
  if(y>=camera[1])return camera;
  const c=[camera[0],y,camera[2]],head=[owner[0],owner[1]+HEAD,owner[2]];
  if(solidAt(c,0,list)||list.some(s=>!fades(s.name)&&firstHit(c,head,6,[s])<1))return camera;
  // The lowered lens must still hold the head in frame (with the stage aim or a higher one).
  const hud=hudBottom(aspect);
  if(![target,...[110,90,75].map(dy=>[owner[0],owner[1]+dy,owner[2]])].some(a=>onScreen(c,a,head,{fov,aspect,margin:.92,hud})))return camera;
  return c;
}

// Push a camera out of the CLEARANCE shell of every solid (nearest first, a few passes).
export function pushClear(camera,list,margin=CLEARANCE){
  const c=camera.slice();
  for(let pass=0;pass<20;pass++){
    let worst=null,wd=margin;
    for(const s of list){const d=boxDistance(c,s);if(d<wd){wd=d;worst=s;}}
    if(!worst)break;
    const q=c.map((v,i)=>Math.max(worst.lo[i],Math.min(worst.hi[i],v)));
    let dir=c.map((v,i)=>v-q[i]),len=Math.hypot(...dir);
    if(len<1e-6){ // inside the box: leave by the nearest face
      let best=null;
      for(let i=0;i<3;i++){for(const [edge,sign] of [[worst.lo[i],-1],[worst.hi[i],1]]){const e=Math.abs(c[i]-edge);if(!best||e<best.e)best={i,sign,e};}}
      dir=[0,0,0];dir[best.i]=best.sign;len=1;
    }
    for(let i=0;i<3;i++)c[i]=q[i]+dir[i]/len*margin;
  }
  // Two walls meeting at a corner can leave the push oscillating: take the nearest free spot on a ring instead.
  const clear=p=>list.every(s=>boxDistance(p,s)>=margin-.5);
  if(!clear(c)){
    for(let r=20;r<=90;r+=10)for(let k=0;k<16;k++){
      const a=k*Math.PI/8,p=[camera[0]+Math.cos(a)*r,camera[1],camera[2]+Math.sin(a)*r];
      if(clear(p))return p;
    }
  }
  return c;
}

export function fitPartyToAspect(view,party,{aspect=1,fov=68,type='',owner=party?.[0],cabin=false,homeward=false}={}){
  if(!owner||!party)return view;
  const owned=camSolids([owner[0],owner[1]+75,owner[2]]);
  const head=[owner[0],owner[1]+HEAD,owner[2]];
  const list=owned.filter(s=>!(cabin&&/^car /.test(s.name))&&!solidAt(head,2,[s]));
  // 1. Clearance from solids at the stage camera itself.
  let base=pushClear(view.camera,list);
  const hips=type==='leash-attach'||type==='leash-release';
  base=relocateForFurniture(base,{owner,list,target:view.target,fov,aspect,hips,dogs:party.slice(1).map(p=>[p[0],p[1]+25,p[2]])});
  if(isLiftStage(type)||type==='leash-attach')base=relocateForLiftDogs(base,{owner,list,target:view.target,fov,aspect,dogs:party.slice(1).map(p=>[p[0],p[1]+25,p[2]])});
  if(!homeward&&inLobbyWalk(owner,type))base=capPitch(base,{owner,list,target:view.target,fov,aspect});
  const dogs=party.slice(1).map(p=>[p[0],p[1]+25,p[2]]);
  // The journey panel hides the bottom of the window: the head must be above it, a dog only inside the window.
  const inFrame=(camera,p,hud=0)=>onScreen(camera,view.target,p,{fov,aspect,margin:.92,hud});
  const ok=camera=>!solidAt(camera,0,list)&&list.every(s=>boxDistance(camera,s)>=CLEARANCE-1)&&
    !list.some(s=>!fades(s.name)&&firstHit(camera,head,6,[s])<1)&&!furnitureHides(camera,owner,undefined,3,hips);
  // 2. Stand back along the same ray until the head and the nearest dog fit (as far as the room allows).
  const back=base.map((v,i)=>v-view.target[i]),bl=Math.hypot(...back)||1,dir=back.map(v=>v/bl);
  const fits=camera=>inFrame(camera,head,hudBottom(aspect))&&(!dogs.length||dogs.some(d=>inFrame(camera,d,hudBottom(aspect))));
  let best=base,bestK=0;
  // Walking through the door (x 912 and beyond, not clipping the leash): the lens is already swinging to the door side; standing
  // back along the old ray would hold it north of the door until he has passed the jamb.
  const doorWalk=!homeward&&type!=='leash-attach'&&inEntryZone(owner)&&owner[0]>=DOOR_WALK_X-3;
  if(!doorWalk&&!fits(base)){
    let found=null;
    for(let k=STEP;k<=MAX_PULL;k+=STEP){
      const cam=base.map((v,i)=>v+dir[i]*k);
      if(!ok(cam))break;
      best=cam;bestK=k;
      if(fits(cam)){found=cam;break;}
    }
    if(found)best=found;
  }
  let target=view.target;
  // Still no room to stand back: aim the lens so the head (and a dog if possible) is inside the frame.
  if(!inFrame(best,head,hudBottom(aspect))||(dogs.length&&!dogs.some(d=>inFrame(best,d,hudBottom(aspect))))){
    const mid=dogs.length?[(owner[0]+dogs[0][0])/2,(owner[2]+dogs[0][2])/2]:[owner[0],owner[2]];
    const aims=[];
    for(const dy of [110,90,60,30,0,-40])aims.push([owner[0],owner[1]+dy,owner[2]],[mid[0],owner[1]+dy,mid[1]]);
    for(const aim of aims){
      const f=(c,p,hud=0)=>onScreen(c,aim,p,{fov,aspect,margin:.92,hud});
      if(f(best,head,hudBottom(aspect))&&(!dogs.length||dogs.some(d=>f(best,d,hudBottom(aspect))))){target=aim;break;}
    }
  }
  return {camera:best,target};
}

// The eased camera lags the stage camera while a stage glides in; it must still keep its distance from the walls,
// see the owner's head and have the head in frame. Returns the final {camera,target}.
// An eased lens that has not yet come through a sliding door (the shoji lattice of the 和室, the kitchen glass door) while its
// stage camera stands on the other side: it would glide through the door frame and fill the picture with lattice. Cut instead.
export function crossesSlide(eased,desired,doors=SLIDING_DOORS){
  if(!desired)return false;
  return doors.some(d=>{
    const plane=(d.lo[2]+d.hi[2])/2,within=c=>c[0]>d.lo[0]-70&&c[0]<d.hi[0]+70;
    return (within(eased)||within(desired))&&(eased[2]-plane)*(desired[2]-plane)<0&&Math.abs(eased[2]-desired[2])<450;
  });
}
export function settleView(view,party,{aspect=1,fov=68,cabin=false,desired=null,type='',homeward=false}={}){
  const owner=party[0],head=[owner[0],owner[1]+HEAD,owner[2]];
  const list=camSolids([owner[0],owner[1]+75,owner[2]]).filter(s=>!(cabin&&/^car /.test(s.name))&&!solidAt(head,2,[s]));
  let camera=pushClear(crossesSlide(view.camera,desired?.camera)?desired.camera:view.camera,list),target=view.target;
  camera=relocateForFurniture(camera,{owner,list,target,fov,aspect,dogs:party.slice(1).map(p=>[p[0],p[1]+25,p[2]])});
  if(isLiftStage(type)||type==='leash-attach')camera=relocateForLiftDogs(camera,{owner,list,target,fov,aspect,dogs:party.slice(1).map(p=>[p[0],p[1]+25,p[2]])});
  if(!homeward&&inLobbyWalk(owner,type))camera=capPitch(camera,{owner,list,target,fov,aspect});
  const hidden=c=>list.some(s=>!fades(s.name)&&firstHit(c,head,6,[s])<1)||furnitureHides(c,owner);
  if(hidden(camera)){
    // A wall slipped between lens and head while the camera was gliding: slide the lens towards the head until it is clear.
    for(let k=.1;k<=.7;k+=.1){
      const c=pushClear(camera.map((v,i)=>v+(head[i]-v)*k),list);
      if(!hidden(c)){camera=c;break;}
    }
  }
  if(!onScreen(camera,target,head,{fov,aspect,margin:.97,hud:hudBottom(aspect)})){
    // Prefer an aim that keeps a dog above the panel as well as the head.
    const dogs=party.slice(1).map(p=>[p[0],p[1]+25,p[2]]),both=(inEntryZone(owner)||isLiftStage(type))?aimShowingParty(camera,null,owner,dogs,{fov,aspect,margin:.97}):null;
    if(both)target=both;
    else for(const dy of [110,90,60,30,0,-40]){const aim=[owner[0],owner[1]+dy,owner[2]];
      if(onScreen(camera,aim,head,{fov,aspect,margin:.97,hud:hudBottom(aspect)})){target=aim;break;}}
  }
  // A lift lobby lens that sees the head but whose aim leaves every dog under the journey panel: lower/raise the aim.
  if((isLiftStage(type)||type==='leash-attach')&&aspect<.7&&party.length>1){
    const dogs=party.slice(1).map(p=>[p[0],p[1]+25,p[2]]),aim=aimShowingParty(camera,target,owner,dogs,{fov,aspect,margin:.97});
    if(aim)target=aim;
  }
  // The leash clip in the 玄關 stands the owner close to the lens: the crown (not only the head point) must be inside the frame,
  // otherwise the top edge of the window cuts the head at 0:03. Raise the aim (the head sinks in the frame) while a dog stays.
  if(!homeward&&type==='leash-attach'){
    const hud=hudBottom(aspect),crown=[owner[0],owner[1]+CROWN,owner[2]],dogs=party.slice(1).map(p=>[p[0],p[1]+25,p[2]]);
    const seen=tg=>onScreen(camera,tg,crown,{fov,aspect,margin:.97,hud});
    if(!seen(target)){
      const aims=[target,...[95,110,125,140,160].map(dy=>[owner[0],owner[1]+dy,owner[2]])].filter(tg=>tg[1]>=target[1]-1);
      const ok=aims.find(tg=>seen(tg)&&(!dogs.length||dogs.some(d=>onScreen(camera,tg,d,{fov,aspect,margin:.97,hud}))))||aims.find(seen);
      if(ok)target=ok;
    }
  }
  return {camera,target};
}

// Rate limiter for the final camera in the 玄關: the clear-sight search above can move the lens a long way between two
// neighbouring frames (a cabinet edge crossing the line of sight), which must read as a glide, not a cut. `dt` is journey
// time (a 20x frame is 20 times as long), so the glide takes the same story time at any speed. Snaps on `reset`.
export const FOYER_GLIDE=1100;
export function createFoyerGlide(rate=FOYER_GLIDE){
  let prev=null;
  return {
    reset(){prev=null;},
    hold(camera){prev=camera.slice();},
    // Outside the 玄關 (`engaged` false) the camera is released at once: that is the stage change to the landing camera, a
    // deliberate cut that the player's transition already eases.
    step(camera,dt,{snap=false,engaged=true}={}){
      if(snap||!engaged||!(dt>0)||!prev){prev=engaged?camera.slice():null;return camera;}
      const d=Math.hypot(...camera.map((v,i)=>v-prev[i])),max=rate*dt;
      if(d<=max){prev=camera.slice();return camera;}
      prev=prev.map((v,i)=>v+(camera[i]-v)*max/d);
      return prev.slice();
    },
  };
}
export const inFoyer=([x,y,z])=>y===0&&x>=820&&x<=950&&z>=440&&z<=700;
// The glide camera, or the target camera at once when the lagging lens would stand in/too close to a wall or behind a wall
// or a piece of furniture (a glide must never be worse than the cut it replaces).
export function glideFoyerCamera(glide,camera,dt,{snap=false,engaged=true,owner,target,fov=68,aspect=1}){
  const g=glide.step(camera,dt,{snap,engaged});
  if(g===camera||!owner)return g;
  const head=[owner[0],owner[1]+HEAD,owner[2]],list=camSolids([owner[0],owner[1]+75,owner[2]]).filter(s=>!solidAt(head,2,[s]));
  const bad=crossesSlide(g,camera)||solidAt(g,0,list)||list.some(s=>boxDistance(g,s)<CLEARANCE-1)||list.some(s=>!fades(s.name)&&firstHit(g,head,6,[s])<1)||furnitureHides(g,owner)||(target&&!onScreen(g,target,head,{fov,aspect,margin:.97,hud:hudBottom(aspect)}));
  if(bad){glide.hold(camera);return camera;}
  return g;
}
