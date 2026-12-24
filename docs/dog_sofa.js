// Shared with the daybed mesh: [colour, local x, local z, width, depth].
export const blankets=[['#e8c4cc',-8,-40,70,60],['#cfc3e0',6,25,60,55],
  ['#fafafa',-14,59,50,12],['#dfe6ee',10,-84,52,22]];
export const blanketThickness=z=>9+z%3;
export const sofaPoint=(f,x,z)=>{
  const a=f.angle||0,c=Math.cos(a),s=Math.sin(a);
  return {x:f.x+x*c-z*s,y:f.y+x*s+z*c};
};
// Local cushion centres match the geometry builders. The ladder chair faces -Z.
export function sofaSeats(f,version){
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
    return [{key:f.id+':0',chair:true,itemId:f.id,seat:sofaPoint(f,0,z),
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
    const approach=bed?sofaPoint(f,-f.w/2-42,along*.12):sofaPoint(f,x,f.d/2+42);
    return {itemId:f.id,key:f.id+':'+i,seat:sofaPoint(f,x,z),height:top+(f.elev||0),bedAngle:bed?f.angle||0:null,approach,run:bed?f.w/2+42+x:f.d*.375+42};
  });
}
const angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
// A dog's own place on the bed beside him (life_night.js). It twists in the air to land already facing
// the way it will lie, so nothing turns on the spot next to him.
export function beginBedVisit(place,from,extra){
  const landing=angle(from,place.seat);
  return {...extra,bed:true,run:place.run,lip:place.lip,seat:place.seat,height:place.height,loaf:place.loaf,from:{x:from.x,y:from.y},landing,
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
    duration:slot.chair?15+random()*25:60+random()*120,spin:slot.chair?Math.PI:Math.PI*2+((facing-landing)%(2*Math.PI)+2*Math.PI)%(2*Math.PI),heading:landing};
}
// Eases only at the two ends, so a turn made on the spot never whirls in the middle.
const steady=t=>{const e=.18;t=Math.min(1,Math.max(0,t));return (t<e?t*t/(2*e):t>1-e?1-e-(1-t)*(1-t)/(2*e):t-e/2)/(1-e);};
// ---- The jump itself (owner 12/24) ----
// Times in seconds. Looking at the landing spot, then the gather; the jump phase is push-off, flight,
// forepaws down, hind paws under, and a step or two to the place.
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
const landAt=(v,D)=>v.chair||v.street?D:Math.min(D,Math.max(edgeAt(v,D)+28,D-16));
// A longer leap is longer in the air.
const times=(v,D)=>{const flight=Math.min(.62,Math.max(.40,(landAt(v,D)-14)/190));
  return {flight,take:PUSH+flight,rise:PUSH+flight+ABSORB+SETTLE};};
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
  const H=v.height,L=landAt(v,D),s0=0,u=clamp01(t/PUSH),{flight:F,take:TAKE}=times(v,D),p=clamp01((t-PUSH)/F);
  let q,elevation;
  if(t<PUSH){q=s0+11*u*u;elevation=5*u*u;}
  else if(t<TAKE){
    const from=s0+11,to=L-3;
    // Leaves with the speed of the push, comes down with the speed of the fall.
    q=curve(p,[[0,from],[.5,(from+to)*.5+1],[1,to]]);
    elevation=5+(H+3-5)*p+4*(v.chair?21:17)*p*(1-p);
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
  return {q,elevation,air,jump:{w,
    pitch:curve(t,[[0,.18],[PUSH,.5],[PUSH+.14,.36],[PUSH+.27,.04],[TAKE,-.24],[TAKE+.09,-.1],[TAKE+ABSORB,0]]),
    rise:curve(t,[[0,-4.5],[PUSH,0],[TAKE,0],[TAKE+.08,-2.5],[TAKE+ABSORB,0]]),
    head:curve(t,[[0,.34],[PUSH,.14],[PUSH+.2,-.12],[TAKE-.06,.1],[TAKE+.08,-.14],[TAKE+ABSORB,0]]),
    look:(v.careful?.22:.16)*(1-smooth(t/.14)),
    tail:curve(t,[[0,-.1],[PUSH,-.35],[PUSH+.24,-.45],[TAKE,-.1],[TAKE+.1,.45],[TAKE+ABSORB,0]]),
    kick:t>=TAKE?2:t>=PUSH?1:0,fore,hind}};
}
// Down: walk to the edge looking down, let the forepaws over and reach, take it on the shoulders.
function dropPose(v,u,D){
  const H=v.height,lip=D-edgeAt(v,D),qa=Math.max(0,lip-15),qL=Math.min(D,Math.max(lip+28,D-40));
  const u1=.38,u2=.54,u3=.70,u4=.84;
  const q=u<u1?qa*smooth(u/u1):u<u4?curve(u,[[u1,qa],[u2,qa+7],[u3,qL-7],[u4,qL]]):qL+(D-qL)*smooth((u-u4)/(1-u4));
  const elevation=u<u2?H:u<u3?H+(3-H)*((u-u2)/(u3-u2))**1.6:curve(u,[[u3,3],[.76,-2.5],[u4,0]]);
  const landed=u>(u2+u3)/2;
  const foreFree=smooth((u-u1-.02)/.08)*(1-smooth((u-u3+.07)/.07));
  const hindFree=smooth((u-u3+.14)/.14)*(1-smooth((u-u3-.02)/(u4-u3+.04)));
  const hindDown=u>u3+.01;
  return {q,elevation,jump:{w:smooth((u-u1+.06)/.08)*(1-smooth((u-u4-.02)/.1)),
    pitch:curve(u,[[u1,0],[u2,-.42],[.62,-.46],[u3,-.34],[.78,-.1],[u4+.04,0]]),
    rise:curve(u,[[u1,0],[u2,-1.5],[u3,0],[.76,-2.5],[u4+.04,0]]),
    head:curve(u,[[u1,0],[u2,.06],[u3,.3],[u4,0]]),
    look:-.18*smooth((u-.14)/.2)*(1-smooth((u-u3)/.2)),
    tail:curve(u,[[u1,0],[u2,.25],[u3,-.2],[.78,.35],[1,0]]),
    kick:u>=u3?2:u>=u2?1:0,
    fore:limb(q,elevation,landed?qL:qa,landed?0:H,foreFree,
      curve(u,[[u1,.1],[u2,.6],[u3,.45]]),curve(u,[[u1,1],[u2,1.12],[u3,1.05]]),
      curve(u,[[u1,0],[u2,0],[u3,0]])),
    hind:limb(q,elevation,hindDown?qL:qa,hindDown?0:H,hindFree,
      curve(u,[[u2-.02,-.45],[.66,.05],[u4+.03,.45]]),curve(u,[[u2,.95],[.64,.66],[.76,.62],[u4,.95]]),
      curve(u,[[u2,.3],[.64,.9],[.76,1],[u4,.2]]))}};
}
// Navigation stays anchored to the free take-off cell. Preserve commands queued
// while airborne and hand them back to the grid only when all paws are down.
export function visitPose(v,dt,wake,tv,busy=false){
  v.age+=dt;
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
  const jumped=v.street?0:v.chair?Math.PI/2:v.bed?Math.max(-.6,Math.min(.6,v.spin)):0;
  const rest=v.spin-jumped,turning=v.street?.85:Math.abs(rest)/3.1;
  const {flight:F,take:TAKE,rise:RISE}=times(v,D);
  if(v.phase==='jump'&&v.age>=RISE)enter(v.bed&&Math.abs(rest)<.08?'sleep':'turn');
  if(v.street&&v.phase==='turn'&&v.age>=.85)enter('street');
  if(!v.street&&v.phase==='turn'&&v.age>=turning)enter(v.chair?'perch':v.watch?'watch':'sleep');
  if(!['crouch','jump','downhill'].includes(v.phase)&&(v.leaving||v.age>=v.duration)){
    v.exit=v.heading;enter('downhill');v.waiting=busy;
  }
  const downhill=v.phase==='downhill';
  // A second dog can prepare to leave, but stays planted until the runway clears.
  if(downhill&&v.waiting){v.age=0;v.waiting=busy;}
  // Further to go takes longer.
  const descent=v.quickExit?.42:Math.min(1.35,(v.careful?1.25:1.05)*Math.max(1,D/115));
  if(downhill&&v.age>=descent)return null;
  const progress=v.phase==='jump'?v.age/RISE:downhill?v.age/descent:0;
  if(v.phase==='jump')v.heading=v.landing+jumped*smooth((v.age-PUSH)/F);
  if(v.phase==='turn'&&!v.street)v.heading=v.landing+jumped+rest*steady(v.age/turning);
  if(v.street&&v.phase==='turn'){
    const u=v.age/.85;
    v.heading=v.landing+v.spin*u*u*(3-2*u);
  }
  if(v.phase==='street'||v.phase==='sleep'||v.phase==='watch'||v.phase==='perch')v.heading=v.landing+v.spin;
  if(downhill)v.heading=v.exit+wrap(v.landing+Math.PI-v.exit)*smooth(progress/.34);
  let q=0,elevation=0,jump=null,airborne=false,speed=0,state='stand';
  if(v.phase==='crouch'){
    jump=gatherPose(v,v.age);
  }else if(v.phase==='jump'){
    const leap=leapPose(v,v.age,D);
    ({q,elevation,jump}=leap);airborne=!v.waiting;
    if(v.age>TAKE+ABSORB&&D-landAt(v,D)>3){speed=34;state='walk';airborne=false;}
  }else if(downhill){
    const drop=dropPose(v,progress,D);
    q=D-drop.q;elevation=drop.elevation;
    jump=v.waiting?null:drop.jump;
    airborne=!v.waiting&&progress>=.38&&progress<.9;
    if(!v.waiting&&progress<.38||progress>=.9){speed=45;state='walk';}
  }else{
    q=D;elevation=v.height;
    // Coming round on the seat is done in small steps, never pivoting on planted paws.
    if(v.phase==='turn'&&!v.street&&Math.abs(rest)>.3&&v.age<turning-.15){speed=22;state='walk';}
    else state=v.phase==='street'?'sit':v.phase==='sleep'?'down':(v.phase==='watch'||v.phase==='perch')?'sit':'stand';
  }
  const travel=D>1?q/D:1;
  // With him beside the way, or a tray to clear from the TV seat, the way down curves, in mattress
  // coordinates. Otherwise it is the way up, straight, so planted paws never slide.
  let bendX=0,bendY=0;
  if(downhill&&v.bedAngle!=null&&(v.waitForRise!=null||v.swerve)){
    const c=Math.cos(v.bedAngle),s=Math.sin(v.bedAngle);
    const along=(v.seat.y-v.from.y)*c-(v.seat.x-v.from.x)*s;
    const leavingTV=v.waitForRise!=null;
    const bend=along*(1-smooth(leavingTV?(progress-.19)/.65:(progress-.6)/.4)-travel);
    bendX=-s*bend;bendY=c*bend;
    // Lead a diagonal jump with the nose while the tail swings clear
    // of the opposite chair. Square up before the front paws take weight.
    if(leavingTV){
      const diagonal=along/Math.max(1,Math.hypot(v.seat.x-v.from.x,v.seat.y-v.from.y));
      v.heading+=.16*diagonal*Math.sin(Math.PI*Math.min(1,progress/.9))**2;
    }
  }
  return {seatKey:v.key,airborne,flight:Math.min(1,progress),
    load:v.phase==='crouch'?smooth((v.age-lookTime(v))/.14):0,jump,
    x:v.from.x+(v.seat.x-v.from.x)*travel+bendX,y:v.from.y+(v.seat.y-v.from.y)*travel+bendY,
    elevation,sofa:v.phase,loaf:!!v.loaf,heading:v.heading,
    state,speed,standImmediate:false,playArrived:false,excitement:v.watch?.26:.04,role:null};
}
