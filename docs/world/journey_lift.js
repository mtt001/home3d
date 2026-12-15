import {CORE} from '../building_core.js';

// Derive the lift state from journey time so seeking works in either direction.
export function journeyLiftState(segments,sample){
  const ride=segments.find(s=>s.type==='lift');
  if(!ride)return {height:0,floor:3,open:0,moving:false};
  const {time,t,segment}=sample,phase=segments[segment];
  const arrived=time>=ride.start+ride.duration;
  const moving=phase.type==='lift';
  const call=segments.find(s=>s.type==='lift-call');
  const waiting=phase.type==='lift-call';
  const beforeCall=time<call.start;
  const height=waiting?-1020+1020*t:beforeCall?-1020:moving?sample.position[1]:arrived?-1020:0;
  const floor=waiting?Math.min(3,Math.floor(t*3+1e-8)):CORE.floorHeights.reduce((best,y,i)=>
    Math.abs(y-height)<Math.abs(CORE.floorHeights[best]-height)?i:best,3);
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
