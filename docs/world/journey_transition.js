import {segmentBlocked,solidAt,solidsAround,cameraClear,smoothZone} from './journey_view.js';
// Camera easing uses real frame time, independent of playback speed.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
// Smoothed zones: the camera glides round the owner at a limited speed (120 cm per 0.1 s, real time).
const GLIDE_SPEED=1200,GLIDE_RATE=7,GLIDE_CUT=650;
function glide(held,goal,target,dt){
  const dist=Math.hypot(...goal.map((v,i)=>v-held[i]));
  if(dist<1e-6)return goal;
  if(dist>GLIDE_CUT)return goal;
  const polar=p=>[Math.atan2(p[2]-target[2],p[0]-target[0]),Math.hypot(p[0]-target[0],p[2]-target[2]),p[1]];
  const [a0,r0,h0]=polar(held),[a1,r1,h1]=polar(goal);
  let da=a1-a0;da-=2*Math.PI*Math.round(da/(2*Math.PI));
  const at=f=>{const a=a0+da*f,r=r0+(r1-r0)*f;return [target[0]+Math.cos(a)*r,h0+(h1-h0)*f,target[2]+Math.sin(a)*r];};
  const cap=GLIDE_SPEED*Math.max(dt,1/240);
  let f=Math.min(1,1-Math.exp(-Math.max(dt,1/240)*GLIDE_RATE));
  let p=at(f);
  const moved=Math.hypot(...p.map((v,i)=>v-held[i]));
  if(moved>cap){f*=cap/moved;p=at(f);}
  // Never glide into a wall or behind one: shorten the radius, else cut to the goal.
  if(cameraClear(p,target))return p;
  // The arc is blocked: try the straight line and slightly shorter radii (small steps only), then
  // simply stay put while the old spot still sees the owner, and cut only as a last resort.
  const step=q=>Math.hypot(...q.map((v,i)=>v-held[i]));
  const lin=held.map((v,i)=>v+(goal[i]-v)*f);
  if(cameraClear(lin,target))return lin;
  for(const k of [.97,.94,.9,.85]){
    const q=[target[0]+(p[0]-target[0])*k,p[1],target[2]+(p[2]-target[2])*k];
    if(step(q)<=cap*1.6&&cameraClear(q,target))return q;
  }
  return cameraClear(held,target)?held:goal;
}
export function createJourneyTransition(){
  let segment=null,region=null,from=null,offset=null,current=null,elapsed=0,fade=1,held=null;
  return {
    update(view,{segment:next,region:area,dt,seek=false,lobby=false}){
      if(current===null){
        current={camera:[...view.camera],target:[...view.target]};
        segment=next;region=area;elapsed=.6;held=null;
      }else if(next!==segment||seek){
        from={camera:[...current.camera],target:[...current.target]};
        elapsed=0;segment=next;
        // Ease relative to the (moving) goal, so a fast ride never leaves the old camera behind.
        offset={camera:from.camera.map((v,i)=>v-view.target[i]),target:from.target.map((v,i)=>v-view.target[i])};
        // A straight ease that would pass through a wall is a cut instead.
        {const list=solidsAround(view.target);if(segmentBlocked(from.camera,view.camera,4,list)||solidAt(from.camera,0,list)){elapsed=.6;held=null;}}
      }
      if(area!==region){region=area;fade=0;held=null;}
      const step=Math.max(0,Math.min(.1,dt||0));
      elapsed=Math.min(.6,elapsed+step);fade=Math.min(1,fade+step/.4);
      const t=ease(clamp(elapsed/.6));
      current=from&&t<1?{
        camera:view.target.map((v,i)=>v+offset.camera[i]+(view.camera[i]-view.target[i]-offset.camera[i])*t),
        target:view.target.map((v,i)=>v+offset.target[i]*(1-t))}:
        {camera:[...view.camera],target:[...view.target]};
      // The goal itself may move during the ease; never show a camera inside a solid.
      if(from&&t<1&&(solidAt(current.camera,0,solidsAround(view.target))||segmentBlocked(current.camera,view.camera,2,solidsAround(view.target))))
        current={camera:[...view.camera],target:[...view.target]};
      // Abrupt goal changes inside the 4F flat, lobby and stairwell glide instead of jumping.
      if(held&&!seek&&area===region&&smoothZone(view.target,lobby)&&smoothZone(current.target,lobby)){
        current={camera:glide(held,current.camera,current.target,dt||1/60),target:current.target};
      }
      held=[...current.camera];
      return {...current,opacity:fade<1?Math.sin(Math.PI*fade):0};
    }
  };
}
