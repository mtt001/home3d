// Camera easing uses real frame time, independent of playback speed.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export function createJourneyTransition(){
  let segment=null,region=null,from=null,current=null,elapsed=0,fade=1;
  return {
    update(view,{segment:next,region:area,dt,seek=false}){
      if(current===null){
        current={camera:[...view.camera],target:[...view.target]};
        segment=next;region=area;elapsed=.6;
      }else if(next!==segment||seek){
        from={camera:[...current.camera],target:[...current.target]};
        elapsed=0;segment=next;
      }
      if(area!==region){region=area;fade=0;}
      const step=Math.max(0,Math.min(.1,dt||0));
      elapsed=Math.min(.6,elapsed+step);fade=Math.min(1,fade+step/.4);
      const t=ease(clamp(elapsed/.6));
      current=from&&t<1?{camera:mix(from.camera,view.camera,t),target:mix(from.target,view.target,t)}:
        {camera:[...view.camera],target:[...view.target]};
      return {...current,opacity:fade<1?Math.sin(Math.PI*fade):0};
    }
  };
}
