// Shared with the daybed mesh: [colour, local x, local z, width, depth].
export const blankets=[['#e8c4cc',-8,-40,70,60],['#cfc3e0',6,25,60,55],
  ['#fafafa',-14,59,50,12],['#dfe6ee',10,-84,52,22]];
export const blanketThickness=z=>9+z%3;
export const sofaPoint=(f,x,z)=>{
  const a=f.angle||0,c=Math.cos(a),s=Math.sin(a);
  return {x:f.x+x*c-z*s,y:f.y+x*s+z*c};
};
// Local rectangles follow the tops of the cushions and blankets in the room mesh.
export function seatSupport(f){
  const {w,d}=f,base=f.elev||0
  const rect=(x,z,w,d,y)=>({x,z,w,d,y:base+y});
  const rects=f.category==='daybed'?
    [rect(0,0,w,d,22),rect(0,0,w-4,d-4,36),rect(w/2-6,0,12,d,40),
      ...blankets.map(([,x,z,bw,bd])=>rect(x,z,Math.min(bw,w-16),Math.min(bd,d/3),38+blanketThickness(z)/2)),
      rect(30,28,10,28,47)].sort((a,b)=>b.y-a.y):[rect(0,4,w-10,d-14,48.65)];
  return {x:f.x,y:f.y,w,d,angle:f.angle||0,rects};
}
// Local cushion centres match the geometry builders. The ladder chair faces -Z.
export function sofaSeats(f,version,occupied=false){
  const kind=f.category;
  if(['armchair','woodchair','chair','foldchair'].includes(kind)){
    if(f.visible===false||f.w<36||f.d<38)return [];
    const scanned=version==='v11'&&kind==='chair';
    if(scanned&&f.id==='客廳掃描-9')return []; // raised massage ring
    const floral=scanned&&f.id==='客廳掃描-5';
    const sign=kind==='woodchair'||floral?-1:1;
    const [top,z]=kind==='armchair'?[f.id==='客廳-1'?48.65:46,6]:
      kind==='woodchair'?[50.5,-f.d*.05]:kind==='foldchair'?[53.5,5]:
      [Math.min(46,f.h*.5)+(floral?6.5:3),floral?0:2];
    return [{key:f.id+':0',chair:true,itemId:f.id,top:kind==='armchair'?seatSupport(f):undefined,seat:sofaPoint(f,0,z),
      approach:sofaPoint(f,0,sign*(f.d/2+42)),run:Math.abs(sign*(f.d/2+42)-z),height:top+(f.elev||0)}];
  }
  const bed=f.category==='daybed';
  if(f.visible===false||(!bed&&f.category!=='sofa'))return [];
  const span=bed?f.d-40:f.w*.84;
  if(span<72||(bed?f.w-12:f.d*.75)<63)return [];
  const count=span>=144?2:1;
  return Array.from({length:count},(_,i)=>{
    const along=span*((i+.5)/count-.5);
    // Reserve the bolster end; use the centre of the clear mattress, not the back.
    const z=bed?along-10:f.d*.125,x=bed?-7:along;
    const top=bed?Math.max(36,...blankets.filter(([,bx,bz,w,d])=>
      Math.abs(z-bz)<=Math.min(d,f.d/3)/2&&Math.abs(x-bx)<=w/2)
      .map(([, ,bz])=>38+blanketThickness(bz)/2)):f.h*.5;
    const side=bed&&occupied&&i===0;
    const approach=side?sofaPoint(f,-156,17):bed?sofaPoint(f,-f.w/2-42,along*.12):sofaPoint(f,x,f.d/2+42);
    return {itemId:f.id,key:f.id+':'+i,seat:sofaPoint(f,x,z),height:top+(f.elev||0),
      top:bed?seatSupport(f):undefined,support:{x:f.x,y:f.y,w:f.w,d:f.d,angle:f.angle||0},
      bedAngle:bed?f.angle||0:null,approach,exitChecked:side,lip:side?156-f.w/2:undefined,
      run:side?156+x:bed?f.w/2+42+x:f.d*.375+42};
  });
}
const angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
// A dog's own place on the bed beside him (life_night.js). It twists in the air to land already facing
// the way it will lie, so nothing turns on the spot next to him.
export function beginBedVisit(place,from,extra){
  const landing=angle(from,place.seat);
  return {...extra,top:place.top,bed:true,run:place.run,lip:place.lip,seat:place.seat,height:place.height,loaf:place.loaf,from:{x:from.x,y:from.y},landing,
    spin:wrap(place.facing-landing),phase:'crouch',age:0,duration:Infinity,heading:landing,watch:false};
}
export function beginVisit(slot,from,random,tv,screen){
  const watch=!!(!slot.chair&&tv&&screen&&random()<.42);
  const landing=angle(from,slot.seat);
  if(slot.street){
    const spin=wrap(angle(slot.seat,slot.street)-landing);
    return {...slot,from:{x:from.x,y:from.y},landing,spin,phase:'crouch',age:0,
      duration:14+random()*12,heading:landing,watch:false};
  }
  const facing=watch?angle(slot.seat,screen):landing+Math.PI+(slot.key.endsWith(':0')?-.65:.65);
  return {...slot,from:{x:from.x,y:from.y},landing,watch,phase:'crouch',age:0,
    duration:slot.chair?15+random()*25:60+random()*120,spin:slot.chair?Math.PI:wrap(facing-landing),heading:landing};
}
// Eases only at the two ends, so a turn made on the spot never whirls in the middle.
const steady=t=>{const e=.18;t=Math.min(1,Math.max(0,t));return (t<e?t*t/(2*e):t>1-e?1-e-(1-t)*(1-t)/(2*e):t-e/2)/(1-e);};
// Gather, push off, absorb and settle in seconds.
const GATHER=.24,PUSH=.14,ABSORB=.28,SETTLE=.26;
// 莎拉 is careful: she weighs it and starts over once. Anybody takes a second look at a high seat.
const lookTime=v=>(v.careful?.62:.22)+(v.height>47?.16:0);
const clamp01=t=>Math.min(1,Math.max(0,t));
// Smooth curve through [time,value] keys, without stopping at each one.
function curve(t,keys){
  const n=keys.length;
  if(t<=keys[0][0])return keys[0][1];
  if(t>=keys[n-1][0])return keys[n-1][1];
  let i=1;while(keys[i][0]<t)i++;
  const [a,p]=keys[i-1],[b,q]=keys[i],h=b-a,u=(t-a)/h;
  const slope=j=>j<=0||j>=n-1?0:(keys[j+1][1]-keys[j-1][1])/(keys[j+1][0]-keys[j-1][0]);
  const m0=slope(i-1)*h,m1=slope(i)*h,u2=u*u,u3=u2*u;
  return (2*u3-3*u2+1)*p+(u3-2*u2+u)*m0+(-2*u3+3*u2)*q+(u3-u2)*m1;
}
// How far along the line from the take-off cell to the seat the furniture's edge is.
const edgeAt=(v,D)=>v.run?D*(v.lip??42)/v.run:D*.5;
// Where the forepaws come down: on the seat, with a step or two left on a wide one.
const landAt=(v,D)=>D;
// A longer leap is longer in the air.
const LAUNCH_RATE=1.6;
const times=(v,D)=>{const raw=Math.min(.62,Math.max(.40,(landAt(v,D)-14)/190));
  const flight=raw*LAUNCH_RATE,take=PUSH*LAUNCH_RATE+flight;
  return {flight,take,rise:take+(ABSORB+SETTLE)*LAUNCH_RATE};};
// A leg is planted at a mark (along the line, height of the surface) or free in the air (angle, length, knee).
const limb=(q,elevation,mark,surface,free,angle,len,bend)=>({ds:mark-q,dh:surface-elevation,free:clamp01(free),angle,len,bend});
function gatherPose(v,age){
  const g=clamp01((age-lookTime(v))/GATHER),sq=v.careful?.8:1;
  // She draws back once before she means it, paws where they are.
  const doubt=v.careful?Math.sin(Math.PI*clamp01((age-.24)/.26)):0;
  return {w:smooth(g*4),pitch:curve(g,[[0,0],[.55,.07*sq],[1,.18]]),rise:curve(g,[[0,0],[.6,-5.5*sq],[1,-4.5]]),
    head:curve(g,[[0,.12],[.5,.16],[1,.34]]),look:(v.careful?.22:.16)*smooth(age/.12)-.3*doubt,
    tail:-.1*g,kick:0,
    fore:limb(0,0,0,0,0,0,1,0),hind:limb(0,0,0,0,0,0,1,0)};
}
function leapPose(v,t,D){
  const timing=times(v,D),rawTake=timing.take/LAUNCH_RATE;
  // Time the whole leap by the distance the paws travel. The push and flight
  // share a clock, so the feet leave continuously as the spine extends.
  t=t<timing.take?t/LAUNCH_RATE:rawTake+(t-timing.take)/LAUNCH_RATE;
  const H=v.height,L=landAt(v,D),s0=0,u=clamp01(t/PUSH),TAKE=rawTake,F=TAKE-PUSH,p=clamp01((t-PUSH)/F);
  let q,elevation;
  if(t<PUSH){q=s0+11*u*u;elevation=5*u*u;}
  else if(t<TAKE){
    const from=s0+11,to=L-3;
    // Leaves with the speed of the push, comes down with the speed of the fall.
    q=curve(p,[[0,from],[.5,(from+to)*.5+1],[1,to]]);
    elevation=5+(H+3-5)*p+4*(v.chair?28:17)*p*(1-p);
  }else{
    const a=t-TAKE;
    q=a<ABSORB?L-3+3*smooth(a/.12):L+(D-L)*smooth((a-ABSORB)/SETTLE);
    elevation=a<ABSORB?curve(a,[[0,H+3],[.08,H-3],[.18,H-.5],[ABSORB,H]]):H;
  }
  const a=t-TAKE;
  const air=t<PUSH+.02?0:t<TAKE?1:0;
  // Forefeet come off first; the hind feet push until they are stretched out behind.
  const foreFree=smooth((t-.02)/.1)*(1-smooth((p-.82)/.18));
  const hindFree=smooth((t-PUSH)/.08)*(1-smooth((a-.02)/.11));
  const fore=limb(q,elevation,t<TAKE*.5?s0:L,t<TAKE*.5?0:H,foreFree,
    curve(t,[[0,0],[PUSH,-.15],[PUSH+.09,-.35],[PUSH+.19,.2],[PUSH+.3,.75],[TAKE,.45]]),
    curve(t,[[0,1],[PUSH,.8],[PUSH+.1,.66],[PUSH+.24,.85],[TAKE,1.02]]),
    curve(t,[[0,0],[PUSH,.7],[PUSH+.12,1.1],[PUSH+.26,.3],[TAKE,0]]));
  const hind=limb(q,elevation,t<TAKE*.5?s0:L,t<TAKE*.5?0:H,hindFree,
    curve(t,[[0,0],[PUSH,-.7],[PUSH+.1,-.6],[PUSH+.22,.35],[PUSH+.32,.75],[TAKE+.1,.3]]),
    curve(t,[[0,1],[PUSH,1.12],[PUSH+.1,.95],[PUSH+.22,.66],[PUSH+.33,.66],[TAKE+.1,.85]]),
    curve(t,[[0,0],[PUSH,0],[PUSH+.12,.5],[PUSH+.25,1.1],[TAKE+.1,.3]]));
  // After the paws are under it the rig's own walk takes the last steps.
  const w=1-smooth((a-ABSORB+.06)/.14);
  // Paws travel only while off the ground.
  const paws={fore:clamp01((t-.04)/(TAKE-.04)),hind:clamp01((t-PUSH)/(TAKE+.07-PUSH))};
  return {q,elevation,air,paws,jump:{w,
    pitch:curve(t,[[0,.18],[PUSH,.5],[PUSH+.14,.36],[PUSH+.27,.04],[TAKE,-.24],[TAKE+.09,-.1],[TAKE+ABSORB,0]]),
    rise:curve(t,[[0,-4.5],[PUSH,0],[TAKE,0],[TAKE+.08,-2.5],[TAKE+ABSORB,0]]),
    head:curve(t,[[0,.34],[PUSH,.14],[PUSH+.2,-.12],[TAKE-.06,.1],[TAKE+.08,-.14],[TAKE+ABSORB,0]]),
    look:(v.careful?.22:.16)*(1-smooth(t/.14)),
    tail:curve(t,[[0,-.1],[PUSH,-.35],[PUSH+.24,-.45],[TAKE,-.1],[TAKE+.1,.45],[TAKE+ABSORB,0]]),
    kick:t>=TAKE?2:t>=PUSH?1:0,fore,hind}};
}
// Down: walk to the edge looking down, let the forepaws over and reach, take it on the shoulders.
function dropPose(v,u,D){
  const H=v.height,lip=D-edgeAt(v,D),qa=Math.max(0,lip-15),qL=D;
  const e=v.fastDescent?.035:.08,t=clamp01(u);
  const ease=(t<e?t*t/(2*e):t>1-e?1-e-(1-t)*(1-t)/(2*e):t-e/2)/(1-e);
  const q=D*ease;
  const fall=clamp01((q-qa)/Math.max(1,D-qa));
  const easeFall=(fall<.18?fall*fall/.36:fall>.82?.82-(1-fall)**2/.36:fall-.09)/.82;
  // She keeps the height of the seat until her chest is over the edge, then drops.
  const over=clamp01((fall-.2)/.7)**1.25;
  const elevation=H*(1-(v.bed?easeFall:over)) - (v.bed?2.5:0)*Math.sin(Math.PI*clamp01((fall-.82)/.18))**2;
  const s=fall,landed=s>.5,foreFree=smooth(s/.18)*(1-smooth((s-.78)/.18));
  const hindFree=smooth((s-.12)/.2)*(1-smooth((s-.9)/.1));
  const hindDown=s>.85;
  return {q,elevation,walk:qa?clamp01(q/qa):1,fall,jump:{w:smooth(s/.1)*(1-smooth((s-.88)/.12)),
    pitch:curve(s,[[0,0],[.15,-.42],[.45,-.46],[.78,-.34],[.9,-.1],[1,0]]),
    rise:curve(s,v.bed?[[0,0],[.15,-1],[.72,-1.2],[.9,-5.5],[.96,-3],[1,0]]:[[0,0],[.15,-1],[.85,-.6],[.95,-2.2],[1,-1]]),
    head:curve(s,[[0,0],[.15,.06],[.85,.3],[1,0]]),
    look:-.18*Math.sin(Math.PI*s)**2,
    tail:curve(s,[[0,0],[.15,.25],[.7,-.2],[.9,.35],[1,0]]),
    kick:s>=.85?2:s>=.15?1:0,
    fore:limb(q,elevation,landed?qL:qa,landed?0:H,foreFree,
      curve(s,[[0,.2],[.2,.95],[.45,1.1],[.75,.95],[.9,.55]]),curve(s,[[0,.95],[.25,.9],[.7,1.12],[.9,1.05]]),0),
    hind:limb(q,elevation,hindDown?qL:qa,hindDown?0:H,hindFree,
      curve(s,[[0,-.3],[.35,-.3],[.65,.5],[1,.75]]),curve(s,[[0,.95],[.55,.66],[.8,.62],[1,.95]]),
      curve(s,[[0,.3],[.55,.9],[.8,1],[1,.2]]))}};
}
// A called dog pushes off the lip and lands on the forefeet. The same
// articulated pose drives the shoulders, hocks and spine throughout the leap.
function calledDrop(v,u,D){
  const H=v.height,lip=D-edgeAt(v,D),qa=Math.max(0,lip-15);
  const u1=.16,u2=.29,u3=.58,u4=.76,qL=Math.min(D,Math.max(lip+28,D-12));
  const q=curve(u,[[0,0],[u1,qa],[u2,qa+7],[u3,qL-7],[u4,qL],[1,D]])+
    .12*qa*u*(1-u)**8;
  const elevation=u<u2?H:u<u3?H+(3-H)*((u-u2)/(u3-u2))**1.6:curve(u,[[u3,3],[.68,-2.5],[u4,0]]);
  const landed=u>(u2+u3)/2,foreFree=smooth((u-u1-.02)/.08)*(1-smooth((u-u3+.07)/.07));
  const hindFree=smooth((u-u3+.14)/.14)*(1-smooth((u-u3-.02)/(u4-u3+.04)));
  const hindDown=u>u3+.01;
  return {q,elevation,walk:qa?clamp01(q/qa):1,fall:clamp01((q-qa)/Math.max(1,D-qa)),jump:{
    w:smooth((u-u1+.06)/.08)*(1-smooth((u-u4-.02)/.1)),
    pitch:curve(u,[[u1,0],[u2,-.42],[.48,-.4],[u3,-.18],[.70,0],[1,0]]),
    rise:curve(u,[[u1,0],[u2,-1.5],[u3,0],[.76,-2.5],[u4+.04,0]]),
    head:curve(u,[[u1,0],[u2,.06],[u3,.3],[u4,0]]),
    look:-.18*smooth((u-.14)/.2)*(1-smooth((u-u3)/.2)),
    tail:curve(u,[[u1,0],[u2,.25],[u3,-.2],[.78,.35],[1,0]]),
    kick:u>=u3?2:u>=u2?1:0,
    fore:limb(q,elevation,landed?qL:qa,landed?0:H,foreFree,
      curve(u,[[u1,.1],[u2,.6],[u3,.45]]),curve(u,[[u1,1],[u2,1.12],[u3,1.05]]),0),
    hind:limb(q,elevation,hindDown?qL:qa,hindDown?0:H,hindFree,
      curve(u,[[u2-.02,-.45],[.58,.05],[u4+.03,.45]]),curve(u,[[u2,.95],[.58,.66],[.76,.62],[u4,.95]]),
      curve(u,[[u2,.3],[.58,.9],[.76,1],[u4,.2]]))}};
}
const dropDuration=(v,D)=>{
  if(!v.fastDescent)return Math.min(1.375,(v.careful?1.375:v.front?1.3:1.25)*Math.max(1,D/115));
  if(v.safeDropDuration)return v.safeDropDuration;
  // Bound the actual three-dimensional centre displacement along the drop.
  const sample=v.fastDescent?calledDrop:dropPose;
  const at=u=>{
    const p=sample(v,u,D),aside=Math.sin(Math.PI*u)**2;
    const dx=(v.from.x-v.seat.x)/(D||1),dy=(v.from.y-v.seat.y)/(D||1);
    const c=Math.cos(v.bedAngle||0),n=Math.sin(v.bedAngle||0);
    const along=v.bedAngle!=null&&v.waitForRise!=null?
      ((v.seat.y-v.from.y)*c-(v.seat.x-v.from.x)*n)*.06:0;
    return {x:dx*p.q+((v.swerve?.x||0)-n*along)*aside,
      y:dy*p.q+((v.swerve?.y||0)+c*along)*aside,elevation:p.elevation};
  };
  let length=0,last=at(0),arc=[0];
  for(let i=1;i<=240;i++){
    const p=at(i/240);
    length+=Math.hypot(p.x-last.x,p.y-last.y,p.elevation-last.elevation);arc.push(length);
    last=p;
  }
  v.dropArc=arc;
  return v.safeDropDuration=Math.max(.72,(v.prep||0)+length/170);
};
function dropProgress(v,t){
  if(!v.dropArc)return t;
  const a=v.dropArc,target=clamp01(t)*a[240];
  let lo=0,hi=240;
  while(hi-lo>1){const m=(lo+hi)>>1;if(a[m]<target)lo=m;else hi=m;}
  return (lo+(target-a[lo])/(a[hi]-a[lo]||1))/240;
}
// Check the moving centres through the shared time interval. The extra clearance
// covers the dogs' width and the small sideways adjustment around the owner.
export function canOverlapDrop(v,other){
  if(other.phase!=='downhill'||other.waiting)return false;
  const distance=w=>Math.hypot(w.seat.x-w.from.x,w.seat.y-w.from.y);
  // Separate swept corridors can overlap in time regardless of clock retiming.
  let separate=true;
  for(let i=0;i<=24&&separate;i++)for(let j=0;j<=24;j++){
    const a=i/24,b=j/24;
    const ax=v.seat.x+(v.from.x-v.seat.x)*a,ay=v.seat.y+(v.from.y-v.seat.y)*a;
    const bx=other.seat.x+(other.from.x-other.seat.x)*b,by=other.seat.y+(other.from.y-other.seat.y)*b;
    if(Math.hypot(ax-bx,ay-by)<50+(v.swerve?24:0)+(other.swerve?24:0)){separate=false;break;}
  }
  if(separate)return true;
  const D=distance(v),E=distance(other),duration=dropDuration(v,D),end=dropDuration(other,E)-other.age;
  const point=(w,d,t,total)=>{
    const u=clamp01((t-(w.prep||0))/(total-(w.prep||0)));
    const q=(w.fastDescent?calledDrop:dropPose)(w,dropProgress(w,u),d).q/(d||1);
    return {x:w.seat.x+(w.from.x-w.seat.x)*q,y:w.seat.y+(w.from.y-w.seat.y)*q};
  };
  for(let t=0;t<Math.min(duration,end);t+=1/60){
    const a=point(v,D,t,duration),b=point(other,E,other.age+t,dropDuration(other,E));
    if(Math.hypot(a.x-b.x,a.y-b.y)<60+(v.swerve?24:0)+(other.swerve?24:0))return false;
  }
  return true;
}
// Navigation stays anchored to the free take-off cell. Preserve commands queued
// while airborne and hand them back to the grid only when all paws are down.
export function visitPose(v,dt,wake,tv,busy=false){
  v.motionClock??={advance:1};
  // Once called, finish the already committed leap promptly. The normal
  // landing and absorption curves still run in order.
  v.age+=dt*v.motionClock.advance*(v.phase==='jump'&&v.userExit?2.8:1);
  const enter=phase=>{v.phase=phase;v.age=0;};
  if(wake||v.watch&&!tv)v.leaving=true;
  if(v.phase==='crouch'){
    if(v.leaving)return null;
    // Waiting for the other one: stand looking at the place, not frozen half crouched.
    if(busy)v.age=Math.min(v.age,lookTime(v));
    else if(v.age>=lookTime(v)+GATHER)enter('jump');
  }
  const D=Math.hypot(v.seat.x-v.from.x,v.seat.y-v.from.y);
  // A turn is made mostly on the seat, in small steps; in the air only as much as looks like a jump.
  const jumped=v.street||v.chair?0:v.bed?Math.max(-.6,Math.min(.6,v.spin)):0;
  const rest=v.spin-jumped,turning=v.street?1.15:Math.abs(rest)/2.4;
  const {flight:F,take:TAKE,rise:RISE}=times(v,D);
  // A request during ascent must finish the landing and absorption. Once
  // planted, skip the optional turn and settling animation before leaving.
  if(v.phase==='jump'&&v.age>=(v.userExit?Math.min(RISE,TAKE+ABSORB*LAUNCH_RATE):RISE)){
    if(v.userExit){v.ascentRecall=true;v.leaving=true;v.spin=wrap(v.heading-v.landing);enter('settle');}
    else enter(v.bed&&Math.abs(rest)<.08?'settle':'turn');
  }
  if(v.street&&v.phase==='turn'&&v.age>=1.15)enter('street');
  if(!v.street&&v.phase==='turn'&&v.age>=turning)enter(v.chair?'perch':v.watch?'watch':'settle');
  if(v.phase==='settle'&&v.age>=.72)enter('sleep');
  if(!['crouch','jump','downhill'].includes(v.phase)&&(v.leaving||v.age>=v.duration)){
    v.fastDescent=!!(v.userExit||v.quickExit);
    v.waking=v.phase==='sleep';
    v.prep=v.fastDescent?0:v.phase==='sleep'?.25:v.phase==='watch'||v.phase==='perch'?.25:.18;
    v.exit=v.heading;enter('downhill');v.waiting=false;
  }
  const downhill=v.phase==='downhill';
  if(downhill)v.prep??=0;
  // A second dog can prepare to leave, but stays planted until the runway clears.
  if(downhill){
    const blocked=typeof busy==='function'?busy(v):busy;
    if(!v.startedDrop&&!blocked){v.startedDrop=true;v.waiting=false;}
    else if(!v.startedDrop){v.age=0;v.waiting=true;}
  }
  // Further to go takes longer.
  const descent=dropDuration(v,D);
  if(downhill&&v.age>=descent&&(!v.fastDescent||v.motionClock.complete!==false))return null;
  const progress=v.phase==='jump'?v.age/RISE:downhill?clamp01((v.age-v.prep)/(descent-v.prep)):0;
  if(v.phase==='jump')v.heading=v.landing+jumped*smooth((v.age-PUSH*LAUNCH_RATE)/F);
  if(v.phase==='turn'&&!v.street)v.heading=v.landing+jumped+rest*steady(v.age/turning);
  if(v.street&&v.phase==='turn'){
    const u=v.age/1.15;
    v.heading=v.landing+v.spin*u*u*(3-2*u);
  }
  if(v.phase==='street'||v.phase==='settle'||v.phase==='sleep'||v.phase==='watch'||v.phase==='perch')v.heading=v.landing+v.spin;
  const rising=downhill&&v.age<v.prep;
  if(downhill)v.heading=v.exit+wrap(v.landing+Math.PI-v.exit)*smooth(v.age/(v.prep||.16));
  let q=0,elevation=0,jump=null,paws=null,airborne=false,speed=0,state='stand';
  const drop=downhill?(v.fastDescent?calledDrop:dropPose)(v,dropProgress(v,progress),D):null;
  if(v.phase==='crouch'){
    jump=gatherPose(v,v.age);
  }else if(v.phase==='jump'){
    const leap=leapPose(v,v.age,D);
    ({q,elevation,jump,paws}=leap);airborne=!v.waiting;
    if(v.age>TAKE+ABSORB&&D-landAt(v,D)>3){speed=34;state='walk';airborne=false;}
  }else if(downhill){
    q=D-drop.q;elevation=drop.elevation;
    jump=v.waiting||rising||drop.fall<=0?null:drop.jump;
    airborne=!v.waiting&&drop.fall>.05&&drop.fall<.9;
    if(!rising&&!jump&&drop.walk>0){speed=45;state='walk';}
  }else{
    q=D;elevation=v.height;
    // Coming round on the seat is done in small steps, never pivoting on planted paws.
    if(v.phase==='turn')state='stand';
    else state=v.phase==='street'?'sit':v.phase==='sleep'?'down':(v.phase==='watch'||v.phase==='perch')?'sit':'stand';
  }
  const travel=D>1?q/D:1;
  // Step aside around the owner during descent.
  let bendX=0,bendY=0;
  if(downhill){
    const aside=Math.sin(Math.PI*clamp01(dropProgress(v,progress)))**2;
    if(v.swerve){bendX=v.swerve.x*aside;bendY=v.swerve.y*aside;}
    if(v.bedAngle!=null&&v.waitForRise!=null){
      const c=Math.cos(v.bedAngle),n=Math.sin(v.bedAngle);
      const along=(v.seat.y-v.from.y)*c-(v.seat.x-v.from.x)*n;
      bendX-=n*along*.06*aside;bendY+=c*along*.06*aside;
    }
  }
  const pivot=v.phase==='turn'?v.heading:null;
  const surface={x:v.from.x,y:v.from.y,dx:(v.seat.x-v.from.x)/(D||1),
    dy:(v.seat.y-v.from.y)/(D||1),edge:edgeAt(v,D),height:v.height,support:downhill?v.top||v.support:v.support};
  let feet=null;
  if(v.phase==='jump'){
    feet={from:{...v.from,height:0,heading:v.landing},
      to:{...v.seat,height:v.height,heading:v.landing+jumped},
      progress:clamp01(q/D),down:false};
  }else if(downhill&&!rising&&drop.fall>0&&!v.fastDescent){
    const qa=Math.max(0,D-edgeAt(v,D)-15);
    const start={x:v.seat.x-surface.dx*qa,y:v.seat.y-surface.dy*qa,height:v.height,heading:v.landing+Math.PI};
    feet={from:start,to:{...v.from,height:0,heading:v.landing+Math.PI},
      progress:clamp01((D-q-qa)/(D-qa||1)),down:true};
  }
  if(feet&&jump){
    const u=feet.progress;
    // Off a sofa or a chair the paws come down when the floor is there: the fore pair first.
    const low=downhill&&!v.bed;
    feet.fore=paws?paws.fore:clamp01(u/(low?.82:.75));
    feet.hind=paws?paws.hind:clamp01((u-(low?.17:.12))/(low?.81:.85));
    const free=t=>smooth(t/.10)*(1-smooth((t-.90)/.10));
    jump.fore.free=free(feet.fore);jump.hind.free=free(feet.hind);
  }
  let steps=null;
  if(v.phase==='turn')steps={from:{...v.seat,height:v.height,heading:v.landing+jumped},
    to:{...v.seat,height:v.height,heading:v.landing+v.spin},progress:steady(v.age/turning)};
  else if(downhill&&rising&&Math.abs(wrap(v.landing+Math.PI-v.exit))>.01)steps={
    from:{...v.seat,height:v.height,heading:v.exit},
    to:{...v.seat,height:v.height,heading:v.exit+wrap(v.landing+Math.PI-v.exit)},
    progress:smooth(v.age/v.prep)};
  else if(downhill&&!rising&&drop.fall<=0){
    const qa=Math.max(0,D-edgeAt(v,D)-15),a=v.landing+Math.PI;
    const end={x:v.seat.x-surface.dx*qa,y:v.seat.y-surface.dy*qa};
    steps={from:{...v.seat,height:v.height,heading:a},to:{...end,height:v.height,heading:a},
      progress:drop.walk};
  }
  const glance=v.phase==='settle'?Math.sin(Math.PI*clamp01(v.age/.72))**2:0;
  return {seatKey:v.key,airborne,pivot,surface,feet,steps,glance,rising,motionClock:v.motionClock,
    wake:downhill&&v.waking&&v.fastDescent?Math.max(.06,smooth(v.age/.06)):null,
    softDrop:downhill&&!v.bed,calledDrop:downhill&&v.fastDescent,ascentRecall:!!v.ascentRecall,calledUp:v.phase==='jump'&&!!v.userExit,flight:Math.min(1,progress),
    load:v.phase==='crouch'?smooth((v.age-lookTime(v))/.14):0,jump,
    x:v.from.x+(v.seat.x-v.from.x)*travel+bendX,y:v.from.y+(v.seat.y-v.from.y)*travel+bendY,
    elevation,sofa:v.phase,loaf:!!v.loaf,heading:v.heading,
    state,speed,standImmediate:false,playArrived:false,excitement:v.watch?.26:.04,role:null};
}
