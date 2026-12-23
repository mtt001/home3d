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
      approach:sofaPoint(f,0,sign*(f.d/2+42)),height:top+(f.elev||0)}];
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
    return {itemId:f.id,key:f.id+':'+i,seat:sofaPoint(f,x,z),height:top+(f.elev||0),bedAngle:bed?f.angle||0:null,approach};
  });
}
const angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
// A dog's own place on the bed beside him (life_night.js). It twists in the air to land already facing
// the way it will lie, so nothing turns on the spot next to him.
export function beginBedVisit(place,from,extra){
  const landing=angle(from,place.seat);
  return {...extra,bed:true,seat:place.seat,height:place.height,loaf:place.loaf,from:{x:from.x,y:from.y},landing,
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
// Navigation stays anchored to the free take-off cell. Preserve commands queued
// while airborne and hand them back to the grid only when all paws are down.
export function visitPose(v,dt,wake,tv,busy=false){
  v.age+=dt;
  const enter=phase=>{v.phase=phase;v.age=0;};
  if(wake||v.watch&&!tv)v.leaving=true;
  if(v.phase==='crouch'){
    if(v.leaving)return null;
    if(!busy&&v.age>=.44)enter('jump');
  }
  const rise=v.bed?.8:.62;   // to the back of the daybed is a longer leap
  if(v.phase==='jump'&&v.age>=rise)enter(v.bed?'sleep':'turn');
  if(v.street&&v.phase==='turn'&&v.age>=.85)enter('street');
  if(!v.street&&v.phase==='turn'&&v.age>=(v.chair?Math.PI/2:v.spin)/3.4)enter(v.chair?'perch':v.watch?'watch':'sleep');
  if(!['crouch','jump','downhill'].includes(v.phase)&&(v.leaving||v.age>=v.duration)){
    v.exit=v.heading;enter('downhill');v.waiting=busy;
  }
  const downhill=v.phase==='downhill';
  // A second dog can prepare to leave, but stays planted until the runway clears.
  if(downhill&&v.waiting){v.age=0;v.waiting=busy;}
  const descent=v.quickExit?.30:v.bed?.8:.48;
  if(downhill&&v.age>=descent)return null;
  const t=v.phase==='crouch'?0:v.phase==='jump'?v.age/rise:downhill?1-v.age/descent:1;
  // Turn across a narrow chair on approach, keeping the nose clear of the slats.
  const quarter=v.chair&&!v.street?Math.PI/2:0;
  if(v.chair&&v.phase==='jump')v.heading=v.landing+quarter*t*t;
  if(v.bed&&v.phase==='jump')v.heading=v.landing+v.spin*smooth(t);
  if(v.phase==='turn')v.heading=v.landing+quarter+v.age*3.4;
  if(v.street&&v.phase==='turn'){
    const u=v.age/.85;
    v.heading=v.landing+v.spin*u*u*(3-2*u);
  }
  if(v.phase==='street'||v.phase==='sleep'||v.phase==='watch'||v.phase==='perch')v.heading=v.landing+v.spin;
  if(downhill)v.heading=v.exit+wrap(v.landing+Math.PI-v.exit)*(v.bed?smooth(v.age/descent*1.25):Math.min(1,v.age*7));
  const flight=v.phase==='jump'||downhill;
  const progress=flight?v.age/(downhill?descent:rise):0;
  // The hind legs extend while the dog is still close to the edge on descent.
  // Arrive over the landing mark before extending the forelegs. On the
  // daybed, take the open diagonal between the armchair and folding chair.
  const travel=downhill?1-smooth(progress/.9):smooth(t);
  let bendX=0,bendY=0;
  if(downhill&&v.bedAngle!=null){
    const c=Math.cos(v.bedAngle),s=Math.sin(v.bedAngle);
    const along=(v.seat.y-v.from.y)*c-(v.seat.x-v.from.x)*s;
    // Clear the tray before curving past the chair, in mattress coordinates.
    const leavingTV=v.waitForRise!=null;
    const curve=leavingTV?(progress-.19)/.65:(progress-.16)/.63;
    const bend=along*(1-smooth(curve)-travel);
    bendX=-s*bend;bendY=c*bend;
    // Lead a diagonal jump with the nose while the tail swings clear
    // of the opposite chair. Square up before the front paws take weight.
    if(leavingTV){
      const diagonal=along/Math.max(1,Math.hypot(v.seat.x-v.from.x,v.seat.y-v.from.y));
      v.heading+=.16*diagonal*Math.sin(Math.PI*Math.min(1,progress/.9))**2;
    }
  }
  const air=downhill?Math.max(0,1-progress/.9):t;
  return {seatKey:v.key,airborne:flight&&!v.waiting,flight:progress,load:v.phase==='crouch'?Math.sin(Math.min(1,v.age/.44)*Math.PI*.62):0,
    x:v.from.x+(v.seat.x-v.from.x)*travel+bendX,y:v.from.y+(v.seat.y-v.from.y)*travel+bendY,
    elevation:v.height*air+4*(downhill?32:42)*air*(1-air),sofa:v.phase,loaf:!!v.loaf,heading:v.heading,
    state:v.phase==='street'?'sit':v.phase==='sleep'?'down':(v.phase==='watch'||v.phase==='perch')?'sit':'stand',
    speed:0,standImmediate:false,playArrived:false,excitement:v.watch?.26:.04,role:null};
}
