// What the ground does along the owner's way, read from the drawn surface he walks on, so that he walks a slope and
// takes a flight as a person does: shorter steps going down, one tread a step, the shoe on the tread's middle.
// `tread(x,z)` is the height (cm) at a scene point; (ux,uz) the way he is going.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const SPAN=60,FROM=-90,TO=120,EVERY=2.5,JUMP=6,STEEP=.25,RUN_MIN=24,RUN_MAX=56;
export function readGround(tread,x,z,ux,uz){
  const h=d=>tread(x+ux*d,z+uz*d),g=(h(SPAN)-h(-SPAN))/(2*SPAN);
  if(!(Math.abs(g)>=STEEP))return {g:g||0,step:null};
  // Risers: a jump between neighbouring samples that no ramp walked here would make.
  const risers=[];let last=h(FROM);
  for(let d=FROM+EVERY;d<=TO;d+=EVERY){const y=h(d);if(Math.abs(y-last)>JUMP)risers.push(d-EVERY/2);last=y;}
  if(risers.length<2)return {g,step:null};
  const runs=risers.slice(1).map((d,i)=>d-risers[i]).sort((a,b)=>a-b),run=runs[runs.length>>1];
  if(run<RUN_MIN||run>RUN_MAX)return {g,step:null};
  const near=risers.reduce((a,b)=>Math.abs(b)<Math.abs(a)?b:a);
  // `mid`: the middle of one tread, as a distance along (ux,uz) from the scene's origin.
  return {g,step:{run,mid:x*ux+z*uz+near+run/2,up:g>0}};
}
// The point moved along (ux,uz) to the middle of the tread it is over (at most a third of the run).
export function onTread(step,point,ux,uz){
  const at=point.x*ux+point.z*uz,mid=step.mid+Math.round((at-step.mid)/step.run)*step.run;
  const move=clamp(mid-at,-.35*step.run,.35*step.run);
  point.x+=ux*move;point.z+=uz*move;
  return point;
}
// How much of the downhill walk applies: none on the level, all of it from an 18 % fall.
export const downhill=g=>clamp((-g-.05)/.13,0,1);
