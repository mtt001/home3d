import {CORE} from '../building_core.js';

// Derive the lift state from journey time so seeking works in either direction.
export function journeyLiftState(segments,sample,parkedFloor=0){
  const ride=segments.find(s=>s.type==='lift');
  if(!ride)return {height:0,floor:3,open:0,moving:false};
  const {time,t,segment}=sample,phase=segments[segment];
  const arrived=time>=ride.start+ride.duration;
  const moving=phase.type==='lift';
  const call=segments.find(s=>s.type==='lift-call');
  const waiting=phase.type==='lift-call';
  const beforeCall=time<call.start;
  const parked=Math.max(0,Math.min(CORE.floorHeights.length-1,Math.trunc(parkedFloor)||0));
  const lastFloor=CORE.floorHeights.length-1;
  const travel=parked+(lastFloor-parked)*t;
  const lower=Math.min(lastFloor,Math.floor(travel+1e-8)),upper=Math.min(lastFloor,lower+1);
  const callHeight=CORE.floorHeights[lower]+(CORE.floorHeights[upper]-CORE.floorHeights[lower])*(travel-lower);
  const height=waiting?callHeight:beforeCall?CORE.floorHeights[parked]:moving?sample.position[1]:arrived?-1020:0;
  const floor=waiting?lower:beforeCall?parked:CORE.floorHeights.reduce((best,y,i)=>
    Math.abs(y-height)<Math.abs(CORE.floorHeights[best]-height)?i:best,lastFloor);
  const close=segments.find(s=>s.type==='lift-close');
  const bottomClose=segments.filter(s=>s.type==='lift-close').at(-1);
  const opening=segments.filter(s=>s.type==='lift-open').at(-1);
  let open=0;
  const ease=v=>v*v*(3-2*v);
  if(phase.type==='lift-open')open=ease(t);
  else if(phase.type==='lift-close')open=1-ease(t);
  else if(time>=call.start+call.duration&&time<close.start)open=1;
  else if(time>=opening.start+opening.duration&&time<bottomClose.start)open=1;
  return {height,floor,open,moving:moving||waiting,callFloor:time>=call.start&&time<close.start?3:undefined};
}
