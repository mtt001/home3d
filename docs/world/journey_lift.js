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

// The lift stretch of a walk is three story segments either side of a ride (call door, walk in, shut, ride, open, walk out, shut).
// The lens then stands still outside the car's south side and looks straight across it: the near plane takes away whatever is
// south of the car's inner face, so he is seen from head to feet with the dogs, and nothing sweeps. It only rides up and down
// with the car. One cut in, one cut out.
export const SECTION_FOV=50,SECTION_X=1190,SECTION_CUT_Z=377,SECTION_AFTER=1.4;
export function liftSectionView(segments,sample,aspect=4/3){
  const i=sample.segment,ride=segments.findIndex((s,k)=>s.type==='lift'&&Math.abs(k-i)<=4);
  if(ride<0||segments[i].type==='lift-call')return null;
  // Out into the 1F lobby he walks straight away from this lens: it holds on for a moment, while the lobby camera would still be swinging.
  if(Math.abs(ride-i)===4&&!(i>ride&&sample.position[1]<-900&&sample.time-segments[i].start<SECTION_AFTER))return null;
  const half=Math.tan(SECTION_FOV*Math.PI/360);
  // Far enough for his height and, on a narrow window, for the car and the dogs side by side.
  const reach=Math.max(300,340/(aspect||1))/(2*half),height=2*reach*half;
  const y=sample.position[1],aim=y-10+height*(.5-(aspect<.7?.3:.16));
  return {camera:[SECTION_X,aim+28,342+reach],target:[SECTION_X,aim,342],fov:SECTION_FOV};
}
// A drag during the ride slides this view along the car, never enough to lose him. It does not turn: turned, the flat cut
// through the car's south side left slabs of that side across him. The whole drag stays in the gesture and takes effect on
// the follow camera once he is out.
export const SECTION_SHIFT={side:60,up:35};
export function liftSectionDrag(view,{yaw=0,pitch=0}={}){
  const x=Math.max(-SECTION_SHIFT.side,Math.min(SECTION_SHIFT.side,-yaw*150));
  const y=Math.max(-SECTION_SHIFT.up,Math.min(SECTION_SHIFT.up,pitch*100));
  const shift=([a,b,c])=>[a+x,b+y,c];
  return {camera:shift(view.camera),target:shift(view.target)};
}
// Walking into or out of the car he keeps walking (his feet follow him); he turns to face the door once he has stopped.
export const liftOwnerPose=(insideCabin,moving)=>({walking:!!moving,faceDoor:!!insideCabin&&!moving});
