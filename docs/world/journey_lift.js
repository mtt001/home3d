import {CORE} from '../building_core.js';

// Derive the lift state from journey time so seeking works in either direction.
export function journeyLiftState(segments,sample,parkedFloor=0){
  const rides=segments.filter(s=>s.type==='lift');
  if(!rides.length)return {height:0,floor:3,open:0,moving:false};
  const {time,t,segment}=sample,phase=segments[segment];
  const calls=segments.filter(s=>s.type==='lift-call'),call=calls[0];
  const lastFloor=CORE.floorHeights.length-1;
  const moving=phase.type==='lift';
  // Only the first call brings the car to the caller; later calls find it already parked there.
  const waiting=phase===call;
  const beforeCall=time<call.start;
  const parked=Math.max(0,Math.min(lastFloor,Math.trunc(parkedFloor)||0));
  const travel=parked+(lastFloor-parked)*t;
  const lower=Math.min(lastFloor,Math.floor(travel+1e-8)),upper=Math.min(lastFloor,lower+1);
  const callHeight=CORE.floorHeights[lower]+(CORE.floorHeights[upper]-CORE.floorHeights[lower])*(travel-lower);
  // Between rides the car rests where the last finished ride ended (4F before any ride).
  const done=rides.filter(r=>time>=r.start+r.duration).at(-1);
  const rest=done?done.points.at(-1)[1]:0;
  const height=waiting?callHeight:beforeCall?CORE.floorHeights[parked]:moving?sample.position[1]:rest;
  const nearest=y=>CORE.floorHeights.reduce((best,v,i)=>
    Math.abs(v-y)<Math.abs(CORE.floorHeights[best]-y)?i:best,lastFloor);
  const floor=waiting?lower:beforeCall?parked:nearest(height);
  const opens=segments.filter(s=>s.type==='lift-open'),closes=segments.filter(s=>s.type==='lift-close');
  let open=0;
  const ease=v=>v*v*(3-2*v);
  if(phase.type==='lift-open')open=ease(t);
  else if(phase.type==='lift-close')open=1-ease(t);
  else if(opens.some((o,i)=>closes[i]&&time>=o.start+o.duration&&time<closes[i].start))open=1;
  // The call lamp lights when the button is pressed and goes dark when the car arrives (its doors start to open).
  let callFloor;
  calls.forEach((c,k)=>{
    const end=opens[2*k]?.start;
    if(end!==undefined&&time>=c.start&&time<end)callFloor=nearest(c.points[0][1]);
  });
  return {height,floor,open,moving:moving||waiting,callFloor};
}
