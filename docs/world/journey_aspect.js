// Aspect-aware final framing for the follow camera inside the building (4F flat and lobby, lift lobbies, cabin,
// stairwell, 1F lobby, 管理室, courtyard, gate). Every stage camera is placed for a landscape window; here the real
// lens (vertical fov + window aspect) decides how far back the camera must stand so the owner's head and the dogs
// are in frame, and the camera is kept CLEARANCE cm away from every solid and with a free sight line to the head.
import {solidsAround,solidAt,firstHit} from './journey_view.js';
import {FADE_SOLID} from './journey_occlusion.js';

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
  const base=pushClear(view.camera,list);
  const dogs=party.slice(1).map(p=>[p[0],p[1]+25,p[2]]);
  // The journey panel hides the bottom of the window: the head must be above it, a dog only inside the window.
  const inFrame=(camera,p,hud=0)=>onScreen(camera,view.target,p,{fov,aspect,margin:.92,hud});
  const ok=camera=>!solidAt(camera,0,list)&&list.every(s=>boxDistance(camera,s)>=CLEARANCE-1)&&
    !list.some(s=>!fades(s.name)&&firstHit(camera,head,6,[s])<1);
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
  const hidden=c=>list.some(s=>!fades(s.name)&&firstHit(c,head,6,[s])<1);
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
