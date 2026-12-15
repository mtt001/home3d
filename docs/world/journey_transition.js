import {segmentBlocked,solidAt,solidsAround} from './journey_view.js';
// Camera easing uses real frame time, independent of playback speed.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
export function createJourneyTransition(){
  let segment=null,region=null,from=null,offset=null,current=null,elapsed=0,fade=1;
  return {
    update(view,{segment:next,region:area,dt,seek=false}){
      if(current===null){
        current={camera:[...view.camera],target:[...view.target]};
        segment=next;region=area;elapsed=.6;
      }else if(next!==segment||seek){
        from={camera:[...current.camera],target:[...current.target]};
        elapsed=0;segment=next;
        // Ease relative to the (moving) goal, so a fast ride never leaves the old camera behind.
        offset={camera:from.camera.map((v,i)=>v-view.target[i]),target:from.target.map((v,i)=>v-view.target[i])};
        // A straight ease that would pass through a wall is a cut instead.
        {const list=solidsAround(view.target);if(segmentBlocked(from.camera,view.camera,4,list)||solidAt(from.camera,0,list))elapsed=.6;}
      }
      if(area!==region){region=area;fade=0;}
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
      return {...current,opacity:fade<1?Math.sin(Math.PI*fade):0};
    }
  };
}
