// Shared with the daybed mesh: [colour, local x, local z, width, depth].
export const blankets=[['#e8c4cc',-8,-40,70,60],['#cfc3e0',6,25,60,55],
  ['#fafafa',-14,59,50,12],['#dfe6ee',10,-84,52,22]];
export const blanketThickness=z=>9+z%3;
export const sofaPoint=(f,x,z)=>{
  const a=f.angle||0,c=Math.cos(a),s=Math.sin(a);
  return {x:f.x+x*c-z*s,y:f.y+x*s+z*c};
};
export function sofaSeats(f){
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
    return {key:f.id+':'+i,seat:sofaPoint(f,x,z),height:top+(f.elev||0),approach};
  });
}
const angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function beginVisit(slot,from,random,tv,screen){
  const watch=!!(tv&&screen&&random()<.42);
  const landing=angle(from,slot.seat);
  const facing=watch?angle(slot.seat,screen):landing+Math.PI+(slot.key.endsWith(':0')?-.65:.65);
  return {...slot,from:{x:from.x,y:from.y},landing,watch,phase:'crouch',age:0,
    duration:60+random()*120,spin:Math.PI*2+((facing-landing)%(2*Math.PI)+2*Math.PI)%(2*Math.PI),heading:landing};
}
// Navigation stays anchored to the free take-off cell. Preserve commands queued
// while airborne and hand them back to the grid only when all paws are down.
export function visitPose(v,dt,wake,tv){
  v.age+=dt;
  const enter=phase=>{v.phase=phase;v.age=0;};
  if(wake||v.watch&&!tv)v.leaving=true;
  if(v.phase==='crouch'){
    if(v.leaving)return null;
    if(v.age>=.44)enter('jump');
  }
  if(v.phase==='jump'&&v.age>=.62)enter('turn');
  if(v.phase==='turn'&&v.age>=v.spin/3.4)enter(v.watch?'watch':'sleep');
  if(!['crouch','jump','downhill'].includes(v.phase)&&(v.leaving||v.age>=v.duration)){
    v.exit=v.heading;enter('downhill');
  }
  const downhill=v.phase==='downhill';
  if(downhill&&v.age>=.62)return null;
  const t=v.phase==='crouch'?0:v.phase==='jump'?v.age/.62:downhill?1-v.age/.62:1;
  if(v.phase==='turn')v.heading=v.landing+v.age*3.4;
  if(v.phase==='sleep'||v.phase==='watch')v.heading=v.landing+v.spin;
  if(downhill)v.heading=v.exit+wrap(v.landing+Math.PI-v.exit)*Math.min(1,v.age*5);
  const flight=v.phase==='jump'||downhill;
  const progress=flight?v.age/.62:0;
  // The hind legs extend while the dog is still close to the edge on descent.
  const travel=t*t*(3-2*t);
  return {flight:progress,load:v.phase==='crouch'?Math.sin(Math.min(1,v.age/.44)*Math.PI*.62):0,
    x:v.from.x+(v.seat.x-v.from.x)*travel,y:v.from.y+(v.seat.y-v.from.y)*travel,
    elevation:v.height*t+4*42*t*(1-t),sofa:v.phase,heading:v.heading,
    state:v.phase==='sleep'?'down':v.phase==='watch'?'sit':'stand',
    speed:0,standImmediate:false,playArrived:false,excitement:v.watch?.26:.04,role:null};
}
