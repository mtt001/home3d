// Aspect-aware final framing for the follow camera inside the building (4F flat and lobby, lift lobbies, cabin,
// stairwell, 1F lobby, 管理室, courtyard, gate). Every stage camera is placed for a landscape window; here the real
// lens (vertical fov + window aspect) decides how far back the camera must stand so the owner's head and the dogs
// are in frame, and the camera is kept CLEARANCE cm away from every solid and with a free sight line to the head.
import {solidsAround,solidAt,firstHit,FOYER_FURNITURE} from './journey_view.js';
import {FADE_SOLID,segmentHitsBox} from './journey_occlusion.js';

export const CLEARANCE=63,HEAD=170,MAX_PULL=220,STEP=10;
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

// Furniture between the lens and the owner's head or chest (the 鞋櫃, 白色收納箱 and 鐵力士架 of the 玄關). The runtime fade
// takes a moment (it samples every 80 ms of real time, and at 20x a whole stage lasts a tenth of a second) and a faded cabinet
// is still a grey ghost in front of the owner, so the framing keeps a clear line instead of relying on it.
export const LEAD_MARGIN=30;
export function furnitureHides(camera,owner,boxes=FOYER_FURNITURE,margin=3){
  if(!owner)return false;
  const near=boxes.filter(b=>Math.abs((b.lo[0]+b.hi[0])/2-owner[0])<260&&Math.abs((b.lo[2]+b.hi[2])/2-owner[2])<260);
  if(!near.length)return false;
  return [HEAD,110,60].some(h=>near.some(b=>segmentHitsBox(camera,[owner[0],owner[1]+h,owner[2]],b,2,24,margin)));
}
// Nearest camera (to `camera`) with a free sight line to the owner, clear of every solid and with the head in frame.
// Candidate offsets from the stage camera, nearest first (built once: the search runs every frame while the sight line is blocked).
const OFFSETS=(()=>{
  const list=[];
  for(let dx=-330;dx<=330;dx+=20)for(let dz=-240;dz<=240;dz+=20)for(const dy of [0,40,-30])list.push([dx,dy,dz]);
  return list.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
})();
export function relocateForFurniture(camera,{owner,list,target,fov,aspect,boxes=FOYER_FURNITURE,dogs=[]}){
  // Act a little before the cabinet edge really crosses the line (margin), so the move is a glide and not a cut.
  if(!furnitureHides(camera,owner,boxes,LEAD_MARGIN))return camera;
  const head=[owner[0],owner[1]+HEAD,owner[2]],hud=hudBottom(aspect);
  const cands=OFFSETS.map(o=>[camera[0]+o[0],Math.max(150,Math.min(262,camera[1]+o[1])),camera[2]+o[2]]);
  // Prefer a spot that also shows a dog above the journey panel, then any clear spot.
  const passes=dogs.length?[[LEAD_MARGIN,true],[3,true],[LEAD_MARGIN,false],[3,false]]:[[LEAD_MARGIN,false],[3,false]];
  for(const [margin,needDog] of passes)for(const c of cands){
    const d=Math.hypot(c[0]-owner[0],c[2]-owner[2]);
    // Inside the flat (west of the front wall) and at a sensible distance and height.
    if(d<100||d>520||c[1]>262||c[1]<150||c[0]>942||c[2]<440||c[2]>670)continue;
    if(solidAt(c,0,list)||list.some(s=>boxDistance(c,s)<CLEARANCE-1))continue;
    if(furnitureHides(c,owner,boxes,margin))continue;
    if(list.some(s=>!fades(s.name)&&firstHit(c,head,6,[s])<1))continue;
    // A fading wall may stand between: the owner is then only seen through the fade, so prefer a plainly clear line.
    if(list.some(s=>firstHit(c,head,6,[s])<1))continue;
    // Look at the owner from here: head in frame.
    const t=[owner[0],owner[1]+75,owner[2]];
    if(!onScreen(c,t,head,{fov,aspect,margin:.92,hud}))continue;
    if(needDog&&!dogs.some(d=>onScreen(c,t,d,{fov,aspect,margin:.92,hud})))continue;
    return c;
  }
  return camera;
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

export function fitPartyToAspect(view,party,{aspect=1,fov=68,type='',owner=party?.[0],cabin=false}={}){
  if(!owner||!party)return view;
  const owned=solidsAround([owner[0],owner[1]+75,owner[2]]);
  const head=[owner[0],owner[1]+HEAD,owner[2]];
  const list=owned.filter(s=>!(cabin&&/^car /.test(s.name))&&!solidAt(head,2,[s]));
  // 1. Clearance from solids at the stage camera itself.
  let base=pushClear(view.camera,list);
  base=relocateForFurniture(base,{owner,list,target:view.target,fov,aspect,dogs:party.slice(1).map(p=>[p[0],p[1]+25,p[2]])});
  const dogs=party.slice(1).map(p=>[p[0],p[1]+25,p[2]]);
  // The journey panel hides the bottom of the window: the head must be above it, a dog only inside the window.
  const inFrame=(camera,p,hud=0)=>onScreen(camera,view.target,p,{fov,aspect,margin:.92,hud});
  const ok=camera=>!solidAt(camera,0,list)&&list.every(s=>boxDistance(camera,s)>=CLEARANCE-1)&&
    !list.some(s=>!fades(s.name)&&firstHit(camera,head,6,[s])<1)&&!furnitureHides(camera,owner);
  // 2. Stand back along the same ray until the head and the nearest dog fit (as far as the room allows).
  const back=base.map((v,i)=>v-view.target[i]),bl=Math.hypot(...back)||1,dir=back.map(v=>v/bl);
  const fits=camera=>inFrame(camera,head,hudBottom(aspect))&&(!dogs.length||dogs.some(d=>inFrame(camera,d,hudBottom(aspect))));
  let best=base,bestK=0;
  if(!fits(base)){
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
export function settleView(view,party,{aspect=1,fov=68,cabin=false}={}){
  const owner=party[0],head=[owner[0],owner[1]+HEAD,owner[2]];
  const list=solidsAround([owner[0],owner[1]+75,owner[2]]).filter(s=>!(cabin&&/^car /.test(s.name))&&!solidAt(head,2,[s]));
  let camera=pushClear(view.camera,list),target=view.target;
  camera=relocateForFurniture(camera,{owner,list,target,fov,aspect,dogs:party.slice(1).map(p=>[p[0],p[1]+25,p[2]])});
  const hidden=c=>list.some(s=>!fades(s.name)&&firstHit(c,head,6,[s])<1)||furnitureHides(c,owner);
  if(hidden(camera)){
    // A wall slipped between lens and head while the camera was gliding: slide the lens towards the head until it is clear.
    for(let k=.1;k<=.7;k+=.1){
      const c=pushClear(camera.map((v,i)=>v+(head[i]-v)*k),list);
      if(!hidden(c)){camera=c;break;}
    }
  }
  if(!onScreen(camera,target,head,{fov,aspect,margin:.97,hud:hudBottom(aspect)})){
    for(const dy of [110,90,60,30,0,-40]){const aim=[owner[0],owner[1]+dy,owner[2]];
      if(onScreen(camera,aim,head,{fov,aspect,margin:.97,hud:hudBottom(aspect)})){target=aim;break;}}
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
export const inFoyer=([x,y,z])=>y===0&&x>=780&&x<=950&&z>=440&&z<=700;
// The glide camera, or the target camera at once when the lagging lens would stand in/too close to a wall or behind a wall
// or a piece of furniture (a glide must never be worse than the cut it replaces).
export function glideFoyerCamera(glide,camera,dt,{snap=false,engaged=true,owner,target,fov=68,aspect=1}){
  const g=glide.step(camera,dt,{snap,engaged});
  if(g===camera||!owner)return g;
  const head=[owner[0],owner[1]+HEAD,owner[2]],list=solidsAround([owner[0],owner[1]+75,owner[2]]).filter(s=>!solidAt(head,2,[s]));
  const bad=solidAt(g,0,list)||list.some(s=>boxDistance(g,s)<CLEARANCE-1)||list.some(s=>!fades(s.name)&&firstHit(g,head,6,[s])<1)||furnitureHides(g,owner)||(target&&!onScreen(g,target,head,{fov,aspect,margin:.97,hud:hudBottom(aspect)}));
  if(bad){glide.hold(camera);return camera;}
  return g;
}
