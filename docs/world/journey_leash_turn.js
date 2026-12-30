// Face the rail or the dogs before moving the hands. The preceding walk can
// start the turn; the stationary lead-in gives the feet time to catch up.
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const face=(p,x,z,cx,cy)=>Math.atan2(p[0]-cx-x,-(p[1]-cy-z));

export function leashTurn({segments,s,x,z,cx=0,cy=0,yaw}){
  const seg=segments[s.segment],dir=s.reversed?-1:1;
  const next=segments[s.segment+dir],previous=segments[s.segment-dir];
  if(seg.act==='stow'){
    if(seg.face)yaw=face(seg.face,x,z,cx,cy);
    return {yaw,turning:true};
  }
  if(seg.turnLead){
    if(seg.face)yaw=face(seg.face,x,z,cx,cy);
    return {yaw,turning:true};
  }
  // Hanging the leads up he has no moment to turn first: he comes round in the last steps, so that the rail
  // does not sweep past his hands while they reach for it.
  if(next?.act==='stow'&&next.face){
    const left=s.reversed?s.time-seg.start:seg.start+seg.duration-s.time;
    yaw+=delta(face(next.face,x,z,cx,cy),yaw)*smooth(1-left/.55);
    return {yaw,turning:left<.55};
  }
  if(next?.turnLead&&next.face){
    const left=s.reversed?s.time-seg.start:seg.start+seg.duration-s.time;
    const k=smooth(1-left/1.4);
    yaw+=delta(face(next.face,x,z,cx,cy),yaw)*k;
    return {yaw,turning:left<1.4};
  }
  return {yaw,turning:!!previous?.turnLead&&(s.reversed?seg.start+seg.duration-s.time:s.time-seg.start)<.4};
}

// Ease the first and last fifth of the reach. The middle travels at a
// steadier speed, including on the shorter version of the walk.
function ramp(t){
  const x=clamp(t),a=.2;
  if(x<a)return x*x/(2*a*(1-a));
  if(x>1-a)return 1-(1-x)*(1-x)/(2*a*(1-a));
  return (x-a/2)/(1-a);
}
export function leashClipWeight(type,t,brief=false){
  if(brief&&type==='leash-attach')return ramp(t/.55)*ramp((1-t)/.45);
  if(brief&&type==='leash-release')return ramp(t/.48)*ramp((1-t)/.48);
  if(type==='leash-attach')return ramp((t-.10)/.20)*ramp((1-t)/.34);
  if(type==='leash-release')return ramp(t/.23)*ramp((.9-t)/.30);
  return 0;
}
