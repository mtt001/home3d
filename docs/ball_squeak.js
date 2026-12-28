// The squeeze peaks are also the sound onsets. Times are game seconds.
export function teasePlan(short, dogs) {
  return short
    ? {dogs,duration:1.2, peaks:[.22], barks:dogs>1?[.59,.98]:[.59]}
    : {dogs,duration:2.7, peaks:[.35,1], barks:dogs>1?[1.45,1.85,2.25]:[1.45,1.85]};
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export function squeezeAt(plan,t){
  let s=0;
  for(let i=0;i<plan.peaks.length;i++){
    const peak=plan.peaks[i];
    if(t>=peak-.16&&t<=peak+.17)
      s=Math.max(s,t<peak?smooth((t-peak+.16)/.16):1-smooth((t-peak)/.17));
  }
  return s;
}
// A crossed interval survives slow frames. The caller owns the cursor and never replays it.
export function teaseEvents(plan,previous,t){
  const events=[];
  plan.peaks.forEach((at,i)=>{if(at>previous&&at<=t)events.push({at,kind:'squeak',variant:i});});
  plan.barks.forEach((at,i)=>{if(at>previous&&at<=t)events.push({at,kind:'bark',dog:plan.dogs>1&&i===plan.barks.length-1?1:0});});
  return events.sort((a,b)=>a.at-b.at);
}
