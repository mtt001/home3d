const {hypot,cos,sin,atan2,abs,min,max,floor,sqrt,ceil,PI,exp,round,imul}=Math;
import {TRASH_BIN} from './fpv_nav.js';
import {deskResponse} from './life_desk_pause.js';
import {watchTogether} from './life_watch.js';
import {pairRoutine} from './dog_pair.js';
import {companions} from './life_companions.js';
import {expressive} from './motion_dynamics.js';
import * as lifeModule from './dog_life.js';
import {createDogSocial,createCompanionPlanner} from './dog_social.js';
/*
*Lightweight deterministic navigation and behavior for the model's dog items.
*Usage:const brain=makeDogBrain(model,items); brain.update(dtSeconds);
*Read brain.poses in dog item order and apply x/y/heading to the rendered dogs.
*World coordinates use model plan units (cm here):+x is right,+y is down in
*the plan,heading is radians from +plan x toward +plan y,and speed is units/s.
*phase is a continuous radian value suitable for gait animation. Call
*rebuild(items) after furniture placement/visibility changes; the 20 cm
*navigation grid is rebuilt only when an obstacle changes. Two-dog chase
*bouts are automatic; explicit chase-target hooks remain available.
 */
import * as Traits from './dog_traits.js';
import * as Workout from './dog_workout.js';
import {sofaSeats,beginVisit,visitPose,canOverlapDrop} from './dog_sofa.js';
import {bedPlace} from './life_night.js';
import {createMealVoice} from './dog_meal_voice.js';
import {createDogMemory} from './dog_memory.js';
const CELL=20;
const DOG_RADIUS=13;
const SQRT2=Math.SQRT2;
const TAU=PI*2;
const clamp=(v,lo,hi)=>max(lo,min(hi,v));
const wrap=a=>((a+PI) % TAU+TAU) % TAU-PI;
const dist2=(a,b)=>(a.x-b.x) ** 2+(a.y-b.y) ** 2;
const pointSegmentDistance=segD;
function segD(px,py,x0,y0,x1,y1) {
  const dx=x1-x0,dy=y1-y0;
  const t=clamp(((px-x0)*dx+(py-y0)*dy)/(dx*dx+dy*dy || 1),0,1);
  return hypot(px-(x0+t*dx),py-(y0+t*dy));
}
function inPoly(x,y,points) {
  let inside=false;
  for (let i=0,j=points.length-1; i < points.length; j=i++) {
   const [xi,yi]=points[i],[xj,yj]=points[j];
   if (((yi > y) !== (yj > y)) && x < (xj-xi)*(y-yi)/(yj-yi || 1e-12)+xi) inside=!inside;
  }
  return inside;
}
function itemPoint(item,lx=0,ly=0) {
  const a=item.angle||0,c=cos(a),s=sin(a);
  return { x:item.x+lx*c-ly*s,y:item.y+lx*s+ly*c };
}
function hits(x,y,item,margin=DOG_RADIUS) {
  const dx=x-item.x,dy=y-item.y,a=item.angle||0;
  const lx=dx*cos(a)+dy*sin(a);
  const ly=-dx*sin(a)+dy*cos(a);
  const hx=(item.w || 0)/2,hy=(item.d || 0)/2;
  const ox=max(abs(lx)-hx,0),oy=max(abs(ly)-hy,0);
  return ox*ox+oy*oy < margin*margin||(abs(lx) < hx+margin&&abs(ly) < hy+margin);
}
// Wag/ear excitement 0..1 for the rig: chasing is wild, trotting is cheerful, resting is calm.
function excite(agent,speed=agent.speed) {
  if (agent.state==='chase') return 1;
  if (agent.state === 'walk') return clamp(.42 + speed / 320 + (agent.guideRoute || agent.guideTarget ? .15 : 0), 0, .85);
  return { eat:.35,stand:.3,idle:.2,stretch:.4,sit:.1,down:.05,rest:.05 }[agent.state] ?? .2;
}
function seeded(seed) {
  let n=2166136261;
  for (const ch of String(seed)) n=imul(n ^ ch.charCodeAt(0),16777619);
  return ()=>{ n += 0x6D2B79F5; let t=n; t=imul(t ^ t >>> 15,t | 1); t ^= t+imul(t ^ t >>> 7,t | 61); return ((t ^ t >>> 14) >>> 0)/4294967296; };
}
// Optional Taipei household schedule. Only free dogs start a new activity.
export function dailyPeriod(now){
  const local=new Date(+now+28800000),h=local.getUTCHours();
  const phase=h<6||h>=21?'sleep':h===7||h===18?'meal':h>=13&&h<15?'nap':'active';
  return {phase,slot:local.toISOString().slice(0,13)};
}
export function chooseRememberedCandidate(candidates,history,random=Math.random){
  if(!candidates.length)return null;
  const score=p=>history.reduce((n,x)=>n+(x.place===p.place?1:0),0);
  const best=max(...candidates.map(score));
  // A favourite, not a rule: one time in three they lie down somewhere else.
  const preferred=best&&random()<.67?candidates.filter(p=>score(p)===best):candidates;
  return preferred[floor(random()*preferred.length)];
}
export function rememberedToy(history,fallback=null){
  const count=toy=>history.reduce((n,x)=>n+(x.toy===toy?1:0),0);
  const ball=count('球球'),hidden=count('藏起的玩具');
  return ball>hidden?'球球':hidden>ball?'藏起的玩具':fallback;
}
export function makeDogBrain(model,items,options={}) {
  const mealVoice=createMealVoice(detail=>{
   if (globalThis.CustomEvent&&globalThis.dispatchEvent)
   globalThis.dispatchEvent(new CustomEvent('home3d:dog-meal-voice',{detail}));
  });
  const memory=options.memory||createDogMemory(options.storage);
  const workout=Workout.createWorkout?.(CELL);
  let room=null;
  let routine=null;
  function setRoutine(now){
   routine=now?dailyPeriod(now):null;
   if(routine&&routine.phase!=='active'&&bout)endBout();
    // A free-roam trip to the bowl may already be under way at switch-on.
   for(const a of ds){
   if(routine?.phase==='meal'&&a.state==='eat'&&!a.play?.drink&&!a.play?.care)a.lastMeal=routine.slot;
   if(a.nextAction==='eat')a.mealSlot=routine?.phase==='meal'?routine.slot:null;
   }
  }
  const ds=(items||[]).filter(f=>f.category==='dog').map((item,index)=>({
   item,index,random: seeded((item.id||item.name||index)+(options.seed||'')),path: [],pathIndex: 0,
   goal: null,state: 'idle',speed: 0,speedTarget: 0,phase: 0,clock: 0,until: 0,restSpot: null,
   restState: index % 2 ? 'down' : 'sit',chase: null,routeFailed: false,
  }));
  const agents=ds;
  let indoorTrips=false;
  let nav=null,gridBuilds=0,gridKey='';
  let bout=null,nextBoutAt=24,nextLeader=0;
  function buildGrid(nextItems) {
   gridBuilds++;
   const rooms=model.rooms||[],walls=model.walls||[],openings=model.openings||[];
   const active=[...(nextItems||[]),TRASH_BIN].filter(f=>f.visible!==false&&f.category!=='dog' &&
   (f.elev == null||f.elev < 20)&&f.category!=='curtain'&&f.category!=='doordeco');
   const xs=rooms.flatMap(r=>(r.points||[]).map(p=>p[0]));
   const ys=rooms.flatMap(r=>(r.points||[]).map(p=>p[1]));
   if (!xs.length||!ys.length) { nav={ cells:new Set(),minX:0,minY:0,cols:0,rows:0,active,rooms,walls,openings }; return; }
   const minX=floor(min(...xs)/CELL)*CELL,minY=floor(min(...ys)/CELL)*CELL;
   const maxX=ceil(max(...xs)/CELL)*CELL,maxY=ceil(max(...ys)/CELL)*CELL;
   const cols=round((maxX-minX)/CELL)+1,rows=round((maxY-minY)/CELL)+1;
   const openDoors=openings.filter(o=>['door','slide'].includes(o.type)&&!(o.type==='door'&&o.style==='entry'));
   const closedDoors=openings.filter(o=>o.type==='door'&&o.style==='entry');
    // Room polygons stop at the jambs. Bridge only the kitchen slider's
    // actual threshold, otherwise a whole grid row disappears between rooms.
   const threshold=openDoors.find(o=>o.type==='slide'&&o.name?.startsWith('廚房'));
   const doors=indoorTrips?openDoors.filter(o=>o.type==="door"):[];
   const inRoom=(x,y)=>rooms.some(r=>inPoly(x,y,r.points||[]))||
   doors.some(o=>segD(x,y,o.x0,o.y0,o.x1,o.y1)<=(o.t||15)/2+1)||
   (threshold&&x>=(threshold.x0+threshold.x1)/2&&x<=max(threshold.x0,threshold.x1)&&
     abs(y-threshold.y0)<=(threshold.t||15)/2+1);
   const roomClear=(x,y)=>inRoom(x,y) && Array.from({ length:8 },(_,i)=>i*PI/4)
   .every(a=>inRoom(x+cos(a)*DOG_RADIUS,y+sin(a)*DOG_RADIUS));
   const cells=new Set();
   const isOpenAperture=(x,y,wall)=>openDoors.some(o=>{
   const dx=wall.x1-wall.x0,dy=wall.y1-wall.y0,len=hypot(dx,dy);
   if (len < 1||hypot(o.x1-o.x0,o.y1-o.y0) < 1) return false;
   const lineDistance=(px,py)=>abs((px-wall.x0)*dy-(py-wall.y0)*dx)/len;
   const wallHalf=(wall.t || 15)/2,openingHalf=(o.t || 15)/2;
   if (lineDistance(o.x0,o.y0) > wallHalf+openingHalf+2||lineDistance(o.x1,o.y1) > wallHalf+openingHalf+2) return false;
   const project=(px,py)=>((px-wall.x0)*dx+(py-wall.y0)*dy)/len;
   const a=project(o.x0,o.y0),b=project(o.x1,o.y1),p=project(x,y);
   return p >= min(a,b)-DOG_RADIUS-wallHalf&&p <= max(a,b)+DOG_RADIUS+wallHalf;
   });
   for (let gy=0; gy < rows; gy++) for (let gx=0; gx < cols; gx++) {
   const x=minX+gx*CELL,y=minY+gy*CELL;
   if (!roomClear(x,y)) continue;
   let blocked=active.some(f=>hits(x,y,f));
   if (!blocked) blocked=closedDoors.some(o=>segD(x,y,o.x0,o.y0,o.x1,o.y1) < (o.t || 15)/2+DOG_RADIUS);
   if (!blocked) blocked=walls.some(w=>segD(x,y,w.x0,w.y0,w.x1,w.y1) < (w.t || 15)/2+DOG_RADIUS && !isOpenAperture(x,y,w));
   if (!blocked) cells.add(gy*cols+gx);
   }
   nav={ cells,minX,minY,cols,rows,active,rooms,walls,openings,components:[] };
   const unseen=new Set(cells);
   while (unseen.size) {
   const seed=unseen.values().next().value,component=[],queue=[seed]; unseen.delete(seed);
   for (let q=0; q < queue.length; q++) {
     const id=queue[q],gx=id % cols,gy=floor(id/cols); component.push(id);
     for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
       const nx=gx+dx,ny=gy+dy,next=ny*cols+nx;
       if (nx < 0||ny < 0||nx >= cols||ny >= rows||!unseen.has(next)) continue;
       if (dx&&dy&&(!cells.has(gy*cols+nx)||!cells.has(ny*cols+gx))) continue;
       unseen.delete(next); queue.push(next);
     }
   }
   nav.components.push(component);
   }
   nav.components.sort((a,b)=>b.length-a.length);
   nav.componentOf=new Map();
   nav.components.forEach((component,index)=>component.forEach(id=>nav.componentOf.set(id,index)));
  }
  function cellOf(p) {
   if (!nav) return null;
   const gx=round((p.x-nav.minX)/CELL),gy=round((p.y-nav.minY)/CELL);
   if (gx < 0||gy < 0||gx >= nav.cols||gy >= nav.rows) return null;
   return { gx,gy,id:gy*nav.cols+gx,x:nav.minX+gx*CELL,y:nav.minY+gy*CELL };
  }
  const free=c=>!!c&&nav.cells.has(c.id);
  const connected=c=>nav.componentOf.get(c?.id)===0;
  // Reject disconnected routes in findPath.
  function nearestFree(p){
   const c=cellOf(p);
   if(free(c))return c;
   if(!c)return nearestNavigable(p);
   for(let r=1;r<max(nav.cols,nav.rows);r++)for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
   if(max(abs(x),abs(y))!==r)continue;
   const n=cellOf({x:c.x+x*CELL,y:c.y+y*CELL});
   if(free(n))return n;
   }
   return null;
  }
  function nearestNavigable(p) {
   if (!nav?.cells.size) return null;
   let best=null,bestD=Infinity;
   for (const id of (nav.components[0]||[])) {
   const gx=id % nav.cols,gy=floor(id/nav.cols);
   const x=nav.minX+gx*CELL,y=nav.minY+gy*CELL;
   const d=(x-p.x) ** 2+(y-p.y) ** 2;
   if (d < bestD) { bestD=d; best={ gx,gy,id,x,y }; }
   }
   return best;
  }
  function recoverInvalidAgents(supported=new Set()) {
   for (const a of ds) {
   if(supported.has(a)||a.item.visible===false)continue;
   const cell=cellOf(a.item);
   if (free(cell)&&nav.componentOf.get(cell.id)===0) continue;
   const safe=nearestNavigable(a.item);
   if (!safe) continue;
   a.item.x=safe.x; a.item.y=safe.y;
   a.path=[]; a.pathIndex=0; a.goal=null; a.speed=0; a.speedTarget=0;
   a.state='idle'; a.until=a.clock;
   }
  }
  // Where he stands still: a way through the room bends round his feet, and only a goal beside him leads up to them.
  let standing=null;
  const besideHim=(p,q)=>{
   if(!standing)return 0;
   const d=dist2(p,standing);
   return d<2500&&!stepOK(q,p)?100:d<1296?16:d<2704?4:0;
  };
  function findPath(from,to,keepOut,straight=false) {
   const start=nearestFree(from),goal=nearestFree(to);
   if (!connected(start)||!connected(goal)) return [];
   const open=new Map([[start.id,{...start,g:0,f:hypot(goal.gx-start.gx,goal.gy-start.gy)}]]);
   const parent=new Map(),scores=new Map([[start.id,0]]),closed=new Set();
   const moves=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,SQRT2],[1,-1,SQRT2],[-1,1,SQRT2],[-1,-1,SQRT2]];
   while (open.size) {
   let current;
   for (const n of open.values()) if (!current||n.f < current.f) current=n;
   open.delete(current.id);
   if(current.id===goal.id){
     const ids=[current.id]; while (parent.has(ids[0])) ids.unshift(parent.get(ids[0]));
     return ids.slice(1).map(id=>({ gx:id % nav.cols,gy:floor(id/nav.cols),id,x:nav.minX+id%nav.cols*CELL,y:nav.minY+floor(id/nav.cols)*CELL }));
   }
   closed.add(current.id);
   for (const [dx,dy,cost] of moves) {
     const gx=current.gx+dx,gy=current.gy+dy,id=gy*nav.cols+gx;
     if (gx < 0||gy < 0||gx >= nav.cols||gy >= nav.rows||closed.has(id)) continue;
     const next={gx,gy,id,x:nav.minX+gx*CELL,y:nav.minY+gy*CELL};
     if (!free(next)||keepOut?.has(id)) continue;
     if(dx&&dy&&(!nav.cells.has(current.id+dx)||!nav.cells.has(current.id+dy*nav.cols)))continue;
     const g=current.g+cost+(straight?0:besideHim(next,current));
     if (g >= (scores.get(id) ?? Infinity)) continue;
     parent.set(id,current.id); scores.set(id,g);
     open.set(id,{ ...next,g,f:g+hypot(goal.gx-gx,goal.gy-gy) });
   }
   }
   return [];
  }
  // Walking right of way (owner: the dogs must not pass through each other).
  // A dog is a capsule along its heading. Games and commands keep their own
  // choreography unless their move says `polite` (called over, sent to the
  // bowls), and dogs up on the sofa are out of the way.
  // Lengths in cm. A walk keeps 22 between the body lines, a chase 21.
  const BODY=19,SOLID=22,SLOW_BAND=14,HOLD=.4,PATIENCE=1.5,LAST_RESORT=8;
  const keep=a=>a.chase?SOLID-1:SOLID;
  function bodyGap(p,h,q,j,other=BODY){
   let best=Infinity;
   for(let u=-BODY;u<=BODY;u+=BODY/2)for(let v=-other;v<=other;v+=BODY/2)
   best=min(best,hypot(p.x+u*cos(h)-q.x-v*cos(j),p.y+u*sin(h)-q.y-v*sin(j)));
   return best;
  }
  // On his feet he is given room, as when idle.
  const atRest=()=>room?.ownerActivity&&!room.ownerActivity.afoot;
  function ownerStops(a,next,dt){
   if(routine?.phase==='sleep'||room&&(room.hour>=21||room.hour<6))return false;
   if(!room?.owner||(room.ownerActivity&&!room.ownerActivity.afoot)||room.ownerPath?.length||
   Math.hypot(room.owner.x-stoodX,room.owner.y-stoodY)>=4||a.play||a.guideRoute)return false;
   const p=a.item,o=room.owner,dx=next.x-p.x,dy=next.y-p.y,d=Math.hypot(dx,dy);
    // Thunder: she is on her way to him, he is not in her way.
   if(a.state==='chase'||a.life?.kind==='shelter'){a.ownerSqueezeUntil=null;return false;}
   if(a.ownerSqueezeUntil>a.clock||a.makingRoom>a.clock){a.speed=Math.min(a.speed,18);return false;}
    // Social errands need to reach their companion or destination.
   if(a.life&&['company','follow','welcome'].includes(a.life.kind))return false;
   if(d<.01||(o.x-p.x)*dx+(o.y-p.y)*dy<=0)return false;
    // Already against him (he stopped on her): she walks out, she does not wait in his legs.
   if(bodyGap(p,p.angle||0,o,o.yaw||0,0)<24){if(a.ownerStopSince!=null)a.ownerSqueezeUntil=a.clock+1.5;return false;}
   const reach=65,endX=p.x+dx/d*reach,endY=p.y+dy/d*reach;
   const waiting=a.ownerStopSince!=null;
   if(waiting&&a.clock-a.ownerStopSince>=.6&&
   pointSegmentDistance(o.x,o.y,p.x,p.y,endX,endY)>=38)return false;
   if(!waiting&&(pointSegmentDistance(o.x,o.y,p.x,p.y,endX,endY)>=30||
    Math.hypot(p.x-o.x,p.y-o.y)>55+a.speed*dt))return false;
   a.ownerStopSince??=a.clock;
   a.speed=0;a.stride=0;
   const h=p.angle||0;
   p.angle=wrap(h+clamp(wrap(Math.atan2(o.y-p.y,o.x-p.x)-h),-4*dt,4*dt));
   if(a.clock-a.ownerStopSince>=4){
   if(a.life&&a.nextAction==='life'){
     a.ownerSqueezeUntil=a.clock+6;a.ownerStopSince=null;
     a.speed=Math.min(a.speed,18);return false;
   }
   a.failedOwnerWaits=(a.failedOwnerWaits||0)+1;
   if(a.failedOwnerWaits>=2&&(a.nextAction!=='eat'||a.goal&&dist2(a.goal,o)>=58**2)){
     a.failedOwnerWaits=0;a.ownerSqueezeUntil=a.clock+3;a.speed=Math.min(a.speed,18);
     a.ownerStopSince=null;return false;
   }
   if(a.life)life?.release?.(a);
   if(a.nextAction==='eat'&&a.goal)a.mealWaitAt={x:a.goal.x,y:a.goal.y};
      // An empty path means "at the take-off" to a dog with a seat kept for it: she leapt from where she stood.
   if(a.reserved){a.reserved=null;if(a.asked)a.retry=a.clock+3;}
   a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;
   if(a.chase){a.state='chase';a.chaseRetryAt=a.clock+3;}
   else {a.state='idle';a.until=a.clock+(a.mealWaitAt?24:3+a.index);}
   a.speedTarget=0;
   a.ownerStopSince=null;
   }
   return true;
  }
  // How near the other dog comes if this one takes the next few steps.
  function inTheWay(a){
   const slow=keep(a)+SLOW_BAND;
   const next=a.path[a.pathIndex],dx=next.x-a.item.x,dy=next.y-a.item.y,d=hypot(dx,dy);
   if(d<.01)return null;
   const h=atan2(dy,dx),now=a.item.angle||0;
   let worst=null;
   for(const b of ds){
   if(b===a||b.item.visible===false||b.visit&&b.visit.phase!=='crouch')continue;
   const here=bodyGap(a.item,now,b.item,b.item.angle||0);
   for(const far of [8,16]){
        // A dog called to a spot stops there: do not look past its last step.
     const k=a.play&&a.pathIndex===a.path.length-1?min(far,d):far;
        // It turns while it walks, so try the heading it has part-way round too.
     const p={x:a.item.x+dx/d*k,y:a.item.y+dy/d*k};
     const gap=min(...[h,now+clamp(wrap(h-now),-k*.05,k*.05)].map(j=>bodyGap(p,j,b.item,b.item.angle||0)));
     if(gap<slow&&gap<here-.5&&(!worst||gap<worst.gap))worst={dog:b,gap};
   }
   }
   return worst;
  }
  function detour(a,b){
   const keepOut=new Set(),h=b.item.angle||0;
   for(const id of nav.cells){
   const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+floor(id/nav.cols)*CELL};
   const near=[-BODY,0,BODY].some(k=>hypot(p.x-b.item.x-k*cos(h),p.y-b.item.y-k*sin(h))<SOLID+8);
   if(near&&dist2(p,a.item)>CELL**2)keepOut.add(id);
   }
   const path=a.goal.entry?bowlPath(a,a.goal,keepOut):findPath(a.item,a.goal,keepOut,a.state==='chase');
   if(path.length){a.path=path;a.pathIndex=0;}
  }
  // Make room: `mover` leaves the way of `walker`, when it is only standing
  // about, or (backing off) when the two have walked into each other head-on.
  function stepAside(walker,mover,backOff){
    // A dog on its way up to the sofa keeps its run-up: moved off it, it would leap from the wrong spot.
   const teammate=walker.play?.waitForLane&&mover.play?.watchFetch;
   if((mover.play&&!teammate)||mover.visit||mover.reserved||mover.guidePaused||mover.guideRoute||mover.nextAction==='pair'||
     !backOff&&(mover.pathIndex<mover.path.length||mover.life))return false;
   const way=walker.path.slice(walker.pathIndex,walker.pathIndex+8);
    // Nearest places first, so only one or two need a path search (one for every cell took 40-60 ms).
   const spots=[];
   for(const id of nav.components[0]||[]){
     const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+floor(id/nav.cols)*CELL};
     const d=dist2(p,mover.item);
     if(d<40**2||dist2(p,walker.item)<50**2||way.some(q=>dist2(p,q)<(backOff?26:44)**2))continue;
     spots.push({p,d:mover.waitDog&&walker.play?dist2(p,mover.waitDog.goal):d});
   }
   spots.sort((x,y)=>x.d-y.d);
   let best=null;
   for(let i=0;i<spots.length&&i<24;i++){
     const {p}=spots[i],path=findPath(mover.item,p);
     if(mover.waitDog&&walker.play&&dist2(mover.item,walker.item)<25**2&&path.length&&
       (path[0].x-mover.item.x)*(mover.item.x-walker.item.x)+
       (path[0].y-mover.item.y)*(mover.item.y-walker.item.y)<=0)continue;
      // Already standing in the other one, the first steps out are allowed to be close.
     if(!path.length||path.some(q=>dist2(q,walker.item)<SOLID**2&&dist2(q,mover.item)>=(CELL*2)**2))continue;
     best={p,path};break;
   }
   if(!best||!setRoute(mover,best.p,'walk',null,best.path))return false;
   if(mover.waitDog){
     mover.waitDog=null;mover.nextAction=null;mover.waitRetry=mover.clock+3;
   }
   if(teammate)delete mover.play.heading;
   mover.chaseRetryAt=mover.clock+3;
   if(!backOff)mover.nextAction=null;
   return true;
  }
  // Where the dog will be after `k` more centimetres of its route.
  function ahead(a,k,out={}){
   let x=a.item.x,y=a.item.y,h=a.item.angle||0;
   for(let i=a.pathIndex;i<a.path.length&&k>0;i++){
     const n=a.path[i],d=hypot(n.x-x,n.y-y);
     if(d<.01)continue;
     const s=min(1,k/d);h=atan2(n.y-y,n.x-x);x+=(n.x-x)*s;y+=(n.y-y)*s;k-=d;
   }
   out.x=x;out.y=y;out.h=h;return out;
  }
  // Follow-the-leader for two dogs sent the same way (`play.behind`): one sets
  // off first and the other keeps its distance, easing off and on again instead
  // of stopping and starting like a polite stranger.
  function trail(a,lead,dt){
   let want=1;
    // The follower also waits for a leader that is slow to set off (just down from the sofa).
   if(lead.speed>1||lead.pathIndex>=lead.path.length)a.play.off=true;
   if(a.play.trip&&(a.clock-(a.play.since??=a.clock)<.9||!a.play.off&&a.clock-a.play.since<6))want=0;
   else{
     const here=bodyGap(a.item,a.item.angle||0,lead.item,lead.item.angle||0);
     let near=Infinity;
      // The leader moves on while the follower covers the same stretch.
     for(const k of [14,30]){
       const p=ahead(a,k),q=ahead(lead,k*min(1,(lead.speed||0)*(lead.stride??1)*(lead.turnEase??1)/max(a.speed,60)));
       near=min(near,bodyGap(p,p.h,q,q.h));
     }
     if(near<here-.5)want=clamp((near-SOLID)/18,0,1);
   }
    // In a race it keeps trotting behind a running leader rather than stutter.
   const running=!a.play.trip&&lead.speed>40;
   if(running)want=max(want,.3);
   else if(!a.ease&&want<.35)want=0;
   a.ease=clamp(want,(a.ease??0)-dt*8,(a.ease??0)+dt*2.2);
    if(want>0||a.ease>=.08){a.blocked=max(0,(a.blocked||0)-dt);return max(a.ease,.08);}
    a.ease=0;a.blocked=(a.blocked||0)+dt;
    // Parked in the way: walk round it. Never a deadlock.
    if(lead.pathIndex>=lead.path.length&&a.blocked>1.2&&a.clock>(a.detourAt||0)){a.detourAt=a.clock+1.5;detour(a,lead);}
    if(a.blocked>(a.play.trip&&!a.play.off?6.5:4.5)){if(a.blocked>6)a.blocked=0;return 1;}
    return 0;
  }
  // Both dogs to one room: who leads, and which of two parking places each
  // takes, so that neither has to walk through the other.
  function tripPlan(ids,points){
    const goals=[];
    for(const id of ids){const g=tripGoal(id,points,goals[0]);if(!g)return null;goals.push(g);}
    if(ids.length<2)return [{id:ids[0],goal:goals[0],behind:null}];
    const group=ids.map(id=>ds.find(a=>a.item.id===id));
    let best=null;
    for(const swap of [0,1])for(const lead of [0,1]){
      const g=swap?[goals[1],goals[0]]:goals,follow=1-lead;
      const paths=group.map((d,i)=>findPath(d.item,g[i]));
      const length=(path,from)=>path.reduce((n,p,i)=>n+hypot(p.x-(i?path[i-1].x:from.x),p.y-(i?path[i-1].y:from.y)),0);
      const crosses=(path,at,from)=>path.some((p,i)=>{
        const q=path[i-1]??from;
        return segD(at.x,at.y,q.x,q.y,p.x,p.y)<SOLID+25;
      });
      const score=length(paths[lead],group[lead].item)+
        (crosses(paths[follow],g[lead],group[follow].item)?600:0)+(crosses(paths[lead],group[follow].item,group[lead].item)?1000:0)+
        .2*length(paths[follow],group[follow].item);
      if(!best||score<best.score)best={score,list:[lead,follow].map(i=>({id:ids[i],goal:g[i],behind:i===follow?ids[lead]:null}))};
    }
    return best.list;
  }
  // Two dogs left standing in one another (a jump down, a walk given up): the
  // one that can spare the move gets up and finds its own place. Friendly
  // nose-to-nose moments are meant to touch.
  let crowded=0,asideAt=0;
  function makeRoom(dt){
    const settled=a=>a.pathIndex>=a.path.length&&!a.waitDog&&!a.play&&!a.visit&&!a.reserved&&!a.chase&&!a.guidePaused&&!a.guideRoute&&
      a.item.visible!==false&&a.nextAction!=='pair'&&!['meet','waitMate','groom','relax','nest','shelter'].includes(a.life?.kind);
    const [a,b]=ds;
    if(ds.length!==2||!settled(a)||!settled(b)||bodyGap(a.item,a.item.angle||0,b.item,b.item.angle||0)>=20){crowded=0;return;}
    const overlapping=dist2(a.item,b.item)<25**2;
    if(!overlapping&&(crowded+=dt)<1)return;
    crowded=-6;   // one nudge, then leave them be for a while
    const keen=d=>d.state==='eat'?3:d.life?2:d.state==='down'?1:0;
    if(overlapping){if(asideAt>ds[0].clock)return;asideAt=ds[0].clock+.5;}   // not a search every frame
    for(const mover of [...ds].sort((x,y)=>keen(x)-keen(y)||y.index-x.index))
      if(stepAside(mover===a?b:a,mover,true)){mover.nextAction=null;return;}
  }
  // Making way for him (owner 12/22: the dogs must not be walked through).
  // His next stretch of floor is sampled once a step; a dog on it gets up and
  // steps to the side, one about to cross it waits, and he slows for at most a second.
  const REACH=200,STEP_CM=10,AHEAD=30,SPOTS=[30,40,50,60,72,84,96];
  const way=new Float64Array((REACH/STEP_CM+2)*3);
  let wayN=0,stuck=null,stride=1,waited=0,lastX=NaN,lastY=NaN,velX=0,velY=0,idle=0;
  const addWay=(x,y,d)=>{way[wayN*3]=x;way[wayN*3+1]=y;way[wayN*3+2]=d;wayN++;};
  const soon={x:0,y:0,h:0};
  function traceWay(owner,path,dt){
    const moved=Number.isFinite(lastX)?hypot(owner.x-lastX,owner.y-lastY):0;
    if(moved>9*dt&&moved<300*dt){velX=(owner.x-lastX)/moved;velY=(owner.y-lastY)/moved;idle=0;}else idle+=dt;
    lastX=owner.x;lastY=owner.y;wayN=0;
    if(path?.length){
      let x=owner.x,y=owner.y,done=0,next=0;
      addWay(x,y,0);next=STEP_CM;
      for(let i=0;i<path.length&&next<=REACH;i++){
        const q=path[i],d=hypot(q.x-x,q.y-y);
        while(next<=done+d&&next<=REACH){const k=(next-done)/d;addWay(x+(q.x-x)*k,y+(q.y-y)*k,next);next+=STEP_CM;}
        done+=d;x=q.x;y=q.y;
      }
      if(next<=REACH&&done>0)addWay(x,y,done);
    }else if(idle<.15&&(velX||velY))   // steered by hand: straight on for a second
      for(let d=0;d<=120;d+=STEP_CM)addWay(owner.x+velX*d,owner.y+velY*d,d);
  }
  // Once he has stood for a moment, a dog already heading through him takes the way round.
  let stoodX=NaN,stoodY=NaN,stoodFor=0;
  function standHere(owner,dt){
    if(!owner){standing=null;stoodFor=0;stoodX=NaN;return;}
    if(!(hypot(owner.x-stoodX,owner.y-stoodY)<4)){stoodX=owner.x;stoodY=owner.y;stoodFor=0;standing=null;return;}
    stoodFor+=dt;
    if(standing){
      // He stopped against a dog that was already there: after a moment she gets up and gives him room. A sleeping dog sleeps on.
      if(routine&&['sleep','nap'].includes(routine.phase)||room&&(room.hour>=21||room.hour<6))return;
      for(const a of ds){
        // A resting dog keeps her place while he works at the bin.
        if(room?.ownerActivity?.id==='trash'&&['down','rest'].includes(a.state))continue;
        if(a.state==='eat'&&!a.play&&bodyGap(a.item,a.item.angle||0,standing,owner.yaw||0,0)<19){
          if(a.ownerMealSearchAt> a.clock)continue;
          a.ownerMealSearchAt=a.clock+.5;
          const spot=apart(a,{x:a.item.x,y:a.item.y});
          if(spot&&dist2(spot,standing)>=58**2&&setRoute(a,spot)){
            a.nextAction='wander';a.lastMeal=null;
          }
          continue;
        }
        const near=!a.asked&&!a.play&&!a.dodge&&!a.visit&&!a.reserved&&!a.waitDog&&!a.guidePaused&&!a.guideRoute&&!a.guideTarget&&a.item.visible!==false&&
          a.pathIndex>=a.path.length&&a.nextAction!=='eat'&&a.state!=='eat'&&a.nextAction!=='pair'&&bodyGap(a.item,a.item.angle||0,standing,owner.yaw||0,0)<24;
        if(!near){a.againstHim=0;continue;}
        if((a.againstHim=(a.againstHim||0)+dt)<1.2)continue;
        a.againstHim=-6;
        const spot=apart(a,{x:a.item.x,y:a.item.y});
        if(spot&&dist2(spot,standing)>dist2(a.item,standing)){a.life=null;setRoute(a,spot,'walk');a.nextAction='wander';a.makingRoom=a.clock+6;}
      }
      return;
    }
    if(stoodFor<.3)return;
    standing={x:stoodX,y:stoodY};
    for(const a of ds){
      if(!a.goal||a.state==='chase'||a.play||a.dodge||a.visit||a.reserved||a.guideRoute||a.guideTarget||a.pathIndex>=a.path.length)continue;
      if(!a.path.some((p,i)=>i>=a.pathIndex&&hypot(p.x-stoodX,p.y-stoodY)<36))continue;
      const path=a.goal.entry?bowlPath(a,a.goal):findPath(a.item,a.goal);
      if(path.length){a.path=path;a.pathIndex=0;}
    }
  }
  function firstStep(){
    const i=wayN>2?2:wayN-1,dx=way[i*3]-way[0],dy=way[i*3+1]-way[1],l=hypot(dx,dy)||1;
    stepX=dx/l;stepY=dy/l;
  }
  const stepOK=(p,q,o=room?.owner)=>!o||atRest()||segD(o.x,o.y,p.x,p.y,q.x,q.y)>=min(20,sqrt(dist2(p,o))-1e-8);
  const launchOK=(p,q,o=room?.owner)=>!o||atRest()||segD(o.x,o.y,p.x,p.y,q.x,q.y)>=35;
  function dropOK(seat,p,o=room?.owner){
    if(!wayN&&o)return segD(o.x,o.y,seat.x,seat.y,p.x,p.y)>=min(30,sqrt(dist2(o,seat)))-.01;
    for(let i=0;i<wayN;i++){
      const x=way[i*3],y=way[i*3+1];
      if(segD(x,y,seat.x,seat.y,p.x,p.y)<min(30,hypot(x-seat.x,y-seat.y))-.01)return false;
    }
    return true;
  }
  // Distance along his way to where a dog lying at (x,y,h) would be in it, or -1.
  function onWay(x,y,h,clear=AHEAD,from=0){
    const c=cos(h),n=sin(h);
    for(let i=from;i<wayN;i++){
      const dx=way[i*3]-x,dy=way[i*3+1]-y,t=clamp(dx*c+dy*n,-BODY,BODY);
      if((dx-t*c)**2+(dy-t*n)**2<clear*clear)return way[i*3+2];
    }
    return -1;
  }
  const yields=a=>!a.visit&&!(a.reserved&&a.pathIndex>=a.path.length&&!a.dodge)&&!a.guidePaused&&!a.guideRoute&&!a.guideTarget&&a.item.visible!==false&&
    a.nextAction!=='pair'&&a.state!=='eat'&&!a.lapTarget&&!a.play?.life&&!a.play?.trip&&!a.play?.polite&&!a.play?.come&&!(a.play&&a.pathIndex<a.path.length);
  function freeAt(x,y){
    return connected(cellOf({x,y}))&&!nav.active.some(f=>hits(x,y,f,2));
  }
  // How far a dog lying at (x,y,h) is inside his legs and feet as he stands now,
  // facing his first step: 10 cm behind to 16 ahead, 12 wide, against an 11 cm body.
  let stepX=0,stepY=0;
  function atFeet(x,y,h,fx=stepX,fy=stepY,ox=way[0],oy=way[1]){
    const c=cos(h),n=sin(h);
    let best=Infinity;
    for(let u=-10;u<=16;u+=6.5){
      const dx=ox+fx*u-x,dy=oy+fy*u-y,t=clamp(dx*c+dy*n,-BODY,BODY);
      best=min(best,(dx-t*c)**2+(dy-t*n)**2);
    }
    return 23-sqrt(best);
  }
  // How far he can still walk before his feet come within 5 cm of her, or -1.
  function toContact(x,y,h){
    for(let i=1;i<wayN&&way[i*3+2]<=60;i++){
      const dx=way[i*3]-way[i*3-3],dy=way[i*3+1]-way[i*3-2],l=hypot(dx,dy)||1;
      if(atFeet(x,y,h,dx/l,dy/l,way[i*3],way[i*3+1])>-5)return way[i*3+2];
    }
    return -1;
  }
  // Whether walking on brings his feet any nearer to her than they are now.
  const crossing=p=>wayN>1&&dist2(p,room.owner)>400&&segD(p.x,p.y,way[0],way[1],way[3],way[4])<20;
  function closingOn(x,y,h){
    const near=max(-5,atFeet(x,y,h)+3);
    for(let i=1;i<wayN;i++){
      const dx=way[i*3]-way[i*3-3],dy=way[i*3+1]-way[i*3-2],l=hypot(dx,dy)||1;
      if(atFeet(x,y,h,dx/l,dy/l,way[i*3],way[i*3+1])>near)return true;
    }
    return false;
  }
  // A free place off his way, reached in a straight line: the shortest walk
  // first, and rather out to the side than back towards him.
  function asideSpot(a,strict=true){
    let best=null,score=Infinity;
    const ox=way[0],oy=way[1],now=max(-4,atFeet(a.item.x,a.item.y,a.item.angle||0));
    for(const out of SPOTS)for(let n=0;n<16;n++){
      const h=n*PI/8,c=cos(h),sn=sin(h),x=a.item.x+c*out,y=a.item.y+sn*out;
      // Sideways from his first step, not along it.
      const cost=out+max(0,45-hypot(x-ox,y-oy))*3+abs(wrap(h-(a.item.angle||0)))*4+max(0,c*stepX+sn*stepY)*30;
      if(cost>=score)continue;
      const hit=onWay(x,y,h);
      if(hit>=0&&(strict||hit<50)||!freeAt(x,y))continue;
      // The route must clear his feet too. From inside the circle, move out.
      if(segD(ox,oy,a.item.x,a.item.y,x,y)<
        min(20,hypot(a.item.x-ox,a.item.y-oy))-.01)continue;
      if(ds.some(b=>b!==a&&(bodyGap({x,y},h,b.item,b.item.angle||0)<SOLID||b.dodge&&hypot(b.dodge.x-x,b.dodge.y-y)<40)))continue;
      let open=true;
      for(let d=CELL/2;d<out&&open;d+=CELL/2)open=d<CELL||freeAt(a.item.x+c*d,a.item.y+sn*d);
      // Getting there, she does not push further into his legs than she is.
      for(let d=0;strict&&d<=out&&open;d+=8)open=atFeet(a.item.x+c*d,a.item.y+sn*d,h)<=now+3;
      if(open){score=cost;best={x,y};}
    }
    return best??(strict?asideSpot(a,false):null);
  }
  function standFor(a,pose,state='stand'){
    pose.id=a.item.id;pose.x=a.item.x;pose.y=a.item.y;pose.heading=a.item.angle||0;pose.speed=a.speed;
    pose.state=state;pose.phase=a.phase;pose.role=null;pose.excitement=excite(a,a.speed);pose.standImmediate=false;
    pose.activity=undefined;pose.focus=null;
  }
  // True while this dog is busy getting out of the way.
  function yieldStep(a,pose,dt){
    let d=a.dodge;
    if(!d){
      if(!wayN||!yields(a))return false;
      // A dog behind him as he sets off stays where it is, unless his way comes back to it.
      const behind=(a.item.x-way[0])*stepX+(a.item.y-way[1])*stepY<-6;
      const walking=a.pathIndex<a.path.length,here=onWay(a.item.x,a.item.y,a.item.angle||0,AHEAD,behind&&hypot(a.item.x-way[0],a.item.y-way[1])>30?4:0);
      if(here<0){
        // Not in it yet: a dog about to cross in front of his feet lets him by.
        if(!walking)return false;
        for(let k=18;k<=40;k+=22){
          const p=ahead(a,k,soon),s=onWay(p.x,p.y,p.h);
          if(s>=0&&s<150){
            // One wait per crossing: after four seconds she goes on.
            a.ownerWaitSince??=a.clock;
            if(a.clock-a.ownerWaitSince>=4)return false;
            a.speed=0;a.stride=0;standFor(a,pose);return true;
          }
        }
        a.ownerWaitSince=null;return false;
      }
      a.ownerWaitSince=null;
      if(!walking&&!crossing(a.item)&&!closingOn(a.item.x,a.item.y,a.item.angle||0))return false;
      if(a.clock<a.spotAt)return false;
      const spot=asideSpot(a);
      if(!spot){a.spotAt=a.clock+.3;return false;}
      // Up from the floor first, then the steps.
      d=a.dodge={x:spot.x,y:spot.y,up:['down','rest','sit','stretch'].includes(pose.state)?.3:0,state:a.state,walking,still:0,h:a.item.angle||0};
      a.speed=0;
    }
    if(!yields(a)){a.dodge=null;return false;}
    const dx=d.x-a.item.x,dy=d.y-a.item.y,far=hypot(dx,dy);
    if(d.up>0){d.up-=dt;standFor(a,pose);return true;}
    if(far>1){
      // Its own heading: a resting dog's routine would otherwise turn it back.
      const turn=wrap(atan2(dy,dx)-d.h);
      d.h=a.item.angle=wrap(d.h+clamp(turn,-dt*7,dt*7));
      // Paws go where the nose points: turn first, then walk, easing in and out.
      const want=abs(turn)<.5?min(85,max(25,far*4)):0;
      a.speed=clamp(want,a.speed-dt*400,a.speed+dt*260);
      let step=min(far,a.speed*dt);
      // A turn can point the first step back toward his feet.
      if(wayN&&step>0){
        const nx=a.item.x+cos(d.h)*step,ny=a.item.y+sin(d.h)*step;
        if(segD(way[0],way[1],a.item.x,a.item.y,nx,ny)<
          min(20,sqrt(dist2(a.item,room.owner))-1e-8)){step=0;a.speed=0;}
      }
      a.item.x+=cos(d.h)*step;a.item.y+=sin(d.h)*step;
      a.phase=(a.phase+dt*a.speed*.18)%TAU;
      d.still=step>0?0:d.still+dt;
      if(d.still>2.7){a.dodge=null;a.spotAt=a.clock+.5;a.speed=0;standFor(a,pose);return true;}
      standFor(a,pose,step>0?'walk':'stand');return true;
    }
    a.speed=0;a.item.angle=d.h;
    if(onWay(a.item.x,a.item.y,d.h)>=0){
      // He changed course, or it stopped short: look again.
      a.dodge=null;standFor(a,pose);return true;
    }
    if(wayN&&onWay(a.item.x,a.item.y,a.item.angle||0,AHEAD+25)>=0){standFor(a,pose);return true;}
    a.dodge=null;
    if(d.walking&&a.goal){
      const path=a.goal.entry?bowlPath(a,a.goal):findPath(a.item,a.goal,undefined,d.state==='chase');
      if(path.length){a.path=path;a.pathIndex=0;}
    }else{
      a.path=[];a.pathIndex=0;a.goal=a.nextAction=null;
      a.speed=a.speedTarget=0;a.state='stand';a.until=a.clock+2;
    }
    return false;
  }
  // The share of his stride he takes: less behind a dog still in the way, for a second at most.
  function ownerPace(owner,dt){
    let want=1;stuck=null;
    // One that stays where it is, for him to walk round.
    for(let i=0;i<ds.length;i++){
      const a=ds[i];
      if(!a.dodge&&a.item.visible!==false&&!a.visit&&(a.state==='eat'&&a.pathIndex>=a.path.length||a.spotAt>a.clock)&&
        onWay(a.item.x,a.item.y,a.item.angle||0,28)>=0)stuck=poses[i];
    }
    const fx=Number.isFinite(owner.yaw)?sin(owner.yaw):stepX,fy=Number.isFinite(owner.yaw)?-cos(owner.yaw):stepY;
    if(wayN>1)for(const a of ds){
      if(a.item.visible===false||a.visit&&a.visit.phase!=='crouch'||a.lapTarget||a.play?.trip||a.state==='eat'&&!a.dodge)continue;   // waiting for a meal to end helps nobody
      const h=a.item.angle||0;
      // Already against her, standing still only keeps them together: walk on.
      if(atFeet(a.item.x,a.item.y,h,fx,fy)>-5){
        if(!a.play&&crossing(a.item)&&waited<.89)stride=want=0;
        continue;
      }
      const s=toContact(a.item.x,a.item.y,h);
      if(s<0)continue;
      want=min(want,clamp((s-STEP_CM)/35,0,1));
    }
    // A second in all for each walk; it starts afresh once he has stopped.
    if(wayN<2)waited=0;
    else if(want<1&&(waited+=(1-want)*dt)>.9)want=1;
    stride=clamp(want,stride-dt*8,stride+dt*5);
  }
  const paws={get nav(){return nav;},CELL,findPath,clearFloor:freeAt,release:a=>life?.release?.(a)};
  // One small step away from the other dog, without turning.
  function sidestep(a,dt){
    const b=ds.find(b=>b!==a&&b.item.visible!==false&&!(poses[b.index].sofa&&poses[b.index].elevation>15));
    const h=a.item.angle||0,gap=b?bodyGap(a.item,h,b.item,b.item.angle||0):Infinity;
    if(gap>=(a.play?40:30))return false;
    const away=atan2(a.item.y-b.item.y,a.item.x-b.item.x);
    // Between the chairs a dog may stand on a cell of the grid that counts as taken: then only the furniture itself is in the way.
    const tight=!freeAt(a.item.x,a.item.y),ok=p=>tight?!nav.active.some(f=>hits(p.x,p.y,f,2)):freeAt(p.x,p.y);
    for(const turn of [0,.7,-.7,1.3,-1.3]){
      const k=20*dt,p={x:a.item.x+k*cos(away+turn),y:a.item.y+k*sin(away+turn)};
      if(ok(p)&&stepOK(a.item,p)&&bodyGap(p,h,b.item,b.item.angle||0)>gap){a.item.x=p.x;a.item.y=p.y;return true;}
    }
    return false;
  }
  // Returns the share of its stride the dog may take now.
  function giveWay(a,dt){
    const me=a.item,play=a.play,now=a.clock,walking=a.pathIndex<a.path.length,next=walking?a.path[a.pathIndex]:null,mate=ds.find(b=>b!==a);
    if(!(now-a.wayAt<.3)||abs(me.x-a.stillX)+abs(me.y-a.stillY)>30){a.stillX=me.x;a.stillY=me.y;a.stillAt=now;}
    a.wayAt=now;const lead=play?.behind&&walking&&mate?.item.id===play.behind&&mate;if(lead)return trail(a,lead,dt);a.ease=undefined;
    // Going in beside a dog already at its bowl: the two lanes are 39 cm apart, so there is nothing to wait for.
    if(a.goal?.entry&&walking&&atGate(a.path[a.path.length-1])&&hypot(me.x-a.goal.entry.x,me.y-a.goal.entry.y)<46&&
       mate&&atGate(mate.item)){a.blocked=0;return 1;}
    // Two dogs in or beside one another can hold each other for ever (the ball
    // never came back): after a while on the same spot a dog with an errand
    // pushes through for two seconds.
    const held=now-a.stillAt;
    // With the ball in her mouth she first looks for a way round a dog that only sits there.
    if(play?.waitForLane&&mate&&a.goal&&held>.8&&mate.pathIndex>=mate.path.length&&now>(a.detourAt||0)){a.detourAt=now+1.5;detour(a,mate);}
    if(play&&mate&&held>(play.trip?12:play.waitForLane&&!mate.play?.watchFetch?6.5:1)&&
      bodyGap(me,me.angle||0,mate.item,mate.item.angle||0)<SOLID+SLOW_BAND){
      if(!play.trip&&held>(play.waitForLane&&!mate.play?.watchFetch?8.5:3))a.stillAt=now;a.blocked=0;return 1;
    }
    // Once it has decided to squeeze past, it goes all the way through.
    if(now<a.squeezeUntil){a.blocked=0;return 1;}
    // Let the first dog turn before the second follows through the passage.
    if(room?.ownerActivity?.id==='wake'&&a.index===1&&play?.life&&walking&&dist2(me,mate.item)<85**2&&
      (mate.pathIndex<mate.path.length||cos((mate.item.angle||0)-mate.play?.heading)<.94))return 0;
    const solid=keep(a);const tvPass=(room?.tv||Traits.activity?.(room)==='tv')&&
      me.x>=650&&me.x<=950&&me.y>=100&&me.y<=350;
    if(tvPass&&!play&&!a.chase&&walking){
      const b=mate,p=next;
      // When two routes meet, the dog stepping away clears the passage first.
      if(b&&dist2(me,b.item)<85**2&&
        (p.x-me.x)*(me.x-b.item.x)+(p.y-me.y)*(me.y-b.item.y)>0){
        a.blocked=0;return 1;
      }
    }
    if(tvPass&&a.reserved&&walking){
      const p=next,dx=p.x-me.x,dy=p.y-me.y,d=hypot(dx,dy);const b=mate;if(b&&d>0){
        const k=min(16,d)/d;if(hypot(me.x+dx*k-b.item.x,me.y+dy*k-b.item.y)>=32)return 1;
      }
    }
    if(a.passEscapeUntil>now)return 1;if(!play&&!a.chase&&!a.guideRoute&&a.nextAction!=='eat'&&walking){
      const b=mate;if(b&&b.item.visible!==false&&dist2(me,b.item)<25**2){
        const p=next,dx=p.x-me.x,dy=p.y-me.y;
        // A pair can start already overlapping. Permit the first step away
        // immediately, even when the usual body clearance cannot be met.
        if(dx*(me.x-b.item.x)+dy*(me.y-b.item.y)>0){a.blocked=0;return 1;}
        if(!a.life&&!a.reserved&&now>=(a.overlapAsideAt||0)){
          a.overlapAsideAt=now+.5;if(stepAside(b,a,true)){
            a.passEscapeUntil=now+2;a.blocked=0;return 1;
          }
        }
      }
    }
    const other=(!play||play.polite||play.trip)&&!a.guideRoute&&walking&&inTheWay(a);if(!other||other.gap>=solid){
      a.blocked=max(0,(a.blocked||0)-dt);
      // A wait left over from strolling does not hold back a game or a command.
      if(now<a.holdUntil&&(!play||play.polite))return 0;if(a.stride===0)a.resumed=now;
      return other?.gap<solid+SLOW_BAND?max(a.chase?.15:.55,(other.gap-solid)/SLOW_BAND):1;
    }
    a.blocked=(a.blocked||0)+dt;
    // Stopped again right after setting off: wait longer each time, not creep and stop.
    if(a.stride!==0)a.hold=now-(a.resumed??-9)<1.5?min(3,(a.hold||HOLD)*2):HOLD;a.holdUntil=now+a.hold;const b=other.dog;
    if(a.blocked>PATIENCE&&now>(a.asideAt||0)){
      a.asideAt=now+2;if(b.pathIndex>=b.path.length)stepAside(a,b,false);
      else if(b.blocked>0&&(a.index>b.index||a.blocked>PATIENCE+2.5)&&!a.life&&!a.reserved&&stepAside(b,a,true))return 0;
    }
    // A roaming dog held up by one that was told to stay there goes elsewhere.
    if(a.blocked>PATIENCE+1.5&&b.play&&b.pathIndex>=b.path.length&&!play&&!a.chase&&!a.life&&!a.reserved){
      a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;a.speed=a.speedTarget=0;a.state='idle';a.until=now+3;a.blocked=0;return 0;
    }
    // Never a deadlock: when nothing else has worked for long, a walking dog
    // squeezes past, sooner when a game is waiting for it. A follower just
    // waits, the owner's next step moves it on.
    // A ball chase can time out, but must never tunnel through a seated dog.
    const last=play?LAST_RESORT/2:LAST_RESORT;if(!play?.trip&&!play?.waitForLane&&!a.chase&&a.blocked>last){
      const close=bodyGap(me,me.angle||0,b.item,b.item.angle||0)<SOLID-4,night=!room||room.hour>=21||room.hour<6;
      const byHim=d=>['shelter','follow','welcome','company','beg','desk'].includes(d.life?.kind);
      // Nothing that matters: she turns back instead of walking through the other one. Once in a while only, or two face to face take turns at it for ever.
      if(!close&&!play&&!a.asked&&!(a.turnedBackAt>now-90)&&!(a.reserved&&(room?.tv||Traits.activity?.(room)==='tv'))&&!night&&a.nextAction!=='eat'&&a.nextAction!=='pair'&&!byHim(a)){
        if(a.life)life?.release?.(a);if(a.reserved){a.reserved=null;a.retry=now+3;}a.turnedBackAt=now;
        a.path=[];a.pathIndex=0;a.goal=null;a.nextAction=null;a.speed=a.speedTarget=0;a.state='idle';a.until=now+3+a.index;a.blocked=0;return 0;
      }
      if(b.pathIndex>=b.path.length&&!byHim(b)&&now>(a.askedRoomAt||-99)+20){a.askedRoomAt=now;
        if(stepAside(a,b,true)){if(b.life){life?.release?.(b);}a.blocked=last-3;return 0;}
      }
      a.squeezeUntil=now+1.5;return 1;
    }
    if(a.goal&&a.blocked>.4+a.index*.3&&now>(a.detourAt||0)){a.detourAt=now+1;detour(a,other.dog);}
    return 0;
  }
  function chooseRestSpot(agent) {
    const beds=nav.active.filter(f=>f.category==='petbed'||f.category==='daybed');
    const reserved=ds.filter(other=>other!==agent &&
      (other.state==='rest'||(other.nextAction==='rest'&&other.pathIndex < other.path.length)))
      .map(other=>other.goal||other.item);
    const candidates=[];
    for (const bed of beds) {
      const sides = bed.category === 'petbed' ? [itemPoint(bed, 0, bed.d / 2 + DOG_RADIUS + 8), itemPoint(bed, 0, -bed.d / 2 - DOG_RADIUS - 8)] :
        [itemPoint(bed,bed.w/2+DOG_RADIUS+8,0),itemPoint(bed,-bed.w/2-DOG_RADIUS-8,0)];
      for (const p of sides) {
        const free=nearestFree(p);
        if (free&&reserved.every(q=>hypot(free.x-q.x,free.y-q.y) >= 48) &&
            !candidates.some(q=>hypot(free.x-q.x,free.y-q.y) < 1)) candidates.push({x:free.x,y:free.y,place:bed.id||bed.name||bed.category});
      }
    }
    if (!candidates.length) return null;
    const remembered=memory.get(agent.item.id);
    const history=[...(remembered?.latestInteractions||[]),{place:remembered?.favoriteRestingPlace}];
    return chooseRememberedCandidate(candidates,history,agent.random);
  }
  function chooseWander(agent) {
    const list=[...nav.cells];
    if (!list.length) return null;
    for (let i=0; i < 40; i++) {
      const id=list[floor(agent.random()*list.length)];
      const p={ x:nav.minX+id%nav.cols*CELL,y:nav.minY+floor(id/nav.cols)*CELL };
      if (hypot(p.x-agent.item.x,p.y-agent.item.y) > 100) return p;
    }
    return null;
  }
  function chooseServing(agent) {
    const gate=nav.active.find(f=>f.category==='doggate');
    if (!gate) return null;
    // Where a dog stands for the meal he serves (life_companions.js): his bowls, outside the gate.
    const bowls=[itemPoint(gate,5,gate.d/2-15),itemPoint(gate,-16,gate.d/2-15)];
    const bowl=bowls[agent.index % bowls.length];
    // The open side is local +y (the bowls sit along local +y), independent
    // of the gate's rotation. Approach from outside that open edge.
    const bowlLocalX=agent.index % 2 ? 26:-26;
    const approach=itemPoint(gate,bowlLocalX,gate.d/2+DOG_RADIUS+12);
    return { point:nearestFree(approach),face:wrap(atan2(bowl.y-approach.y,bowl.x-approach.x)) };
  }
  function servingSpot(id){
    const agent=ds.find(a=>a.item.id===id);
    const spot=agent&&chooseServing(agent);
    if(!spot?.point)return null;
    return {point:spot.point,heading:spot.face};
  }
  // The gate's own two bowls (index.html draws them) sit just inside its front panel, and the gate is
  // open on the other side. A dog walks in there and stops with its muzzle over its bowl: 瑪吉 and 莎拉
  // side by side, angled a little apart. `entry` is the way in; the grid does not cover the inside.
  // BOWL_CLEAR: how far before the open side the way in starts, and where a dog has backed to when it turns.
  const BOWL_REACH=29,BOWL_SPLAY=6,BOWL_CLEAR=6;
  function bowlFor(id){
    const agent=ds.find(a=>a.item.id===id);
    const gate=nav.active.find(f=>f.category==='doggate');
    if(!agent||!gate)return null;
    const side=agent.index%2?1:-1,x=(side<0?-13:14)+side*BOWL_SPLAY,y=gate.d/2-14;
    const bowl=itemPoint(gate,side<0?-13:14,y),deep=sqrt(BOWL_REACH**2-BOWL_SPLAY**2);
    const entry=itemPoint(gate,x,-gate.d/2-BOWL_CLEAR),point={...itemPoint(gate,x,y-deep),entry};
    if(!findPath(agent.item,entry).length&&hypot(agent.item.x-entry.x,agent.item.y-entry.y)>60)return null;
    return {point,heading:atan2(bowl.y-point.y,bowl.x-point.x)};
  }
  // Already inside (at its bowl), it only steps to the spot; otherwise round to the open side and in.
  const atGate=p=>nav.active.some(f=>f.category==='doggate'&&hits(p.x,p.y,f,0));
  function backOut(a){
    if(!atGate(a.item)){a.docked=false;return;}
    // Only a dog that went in to its bowl is between the sides.
    if(a.goal?.entry)a.docked=true;
    if(!a.docked||!a.path[a.pathIndex]||a.path[a.pathIndex].back)return;
    const last=a.path[a.path.length-1];
    if(atGate(last))return;
    const gate=nav.active.find(f=>f.category==='doggate'),in_=itemPoint(gate,0,1),dx=in_.x-gate.x,dy=in_.y-gate.y;
    // Straight out along its own lane, to where the whole dog is clear.
    const deep=(a.item.x-gate.x)*dx+(a.item.y-gate.y)*dy+gate.d/2+BOWL_CLEAR;
    const out={x:a.item.x-dx*deep,y:a.item.y-dy*deep,back:true};
    a.path=[out,...findPath(out,last).slice(1)];a.pathIndex=0;
    if(a.path.length<2)a.path.push({x:last.x,y:last.y});
  }
  function bowlPath(agent,point,keepOut){
    const inside=atGate(agent.item);
    return inside?[{x:point.x,y:point.y}]:[...findPath(agent.item,point.entry,keepOut),point.entry,{x:point.x,y:point.y}];
  }
  // Nobody picks a place to stop on top of the other dog, or of where it is going.
  function apart(agent,point){
    const taken=ds.filter(b=>b!==agent&&b.item.visible!==false&&!b.visit)
      .map(b=>b.pathIndex<b.path.length&&b.goal||b.item);
    const clear=p=>taken.every(q=>hypot(p.x-q.x,p.y-q.y)>=50);
    // Not at his feet either, where he is standing.
    const his=!standing||agent.play||dist2(point,standing)>=58**2;
    if(his&&clear(point))return point;
    let best=null,score=his?45:83;
    for(const id of nav.cells){
      const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+floor(id/nav.cols)*CELL},d=hypot(p.x-point.x,p.y-point.y);
      if(d<score&&(his||dist2(p,standing)>=58**2)&&clear(p)&&findPath(agent.item,p).length){best=p;score=d;}
    }
    return best||(taken.some(q=>dist2(point,q)<20**2)?null:point);
  }
  function setRoute(agent,point,state='walk',face=null,planned) {
    if (!point) return false;
    agent.mealWaitAt=null;
    agent.ownerSqueezeUntil=null;
    if(state==='walk'&&!planned)point=apart(agent,point);
    if(!point)return false;
    let path=planned??findPath(agent.item,point,undefined,state==='chase');
    if (!path.length&&hypot(point.x-agent.item.x,point.y-agent.item.y) > CELL) return false;
    // A goal in the same grid cell still needs a one-cell waypoint so its
    // timed rest/eat state can complete instead of leaving a stationary walk.
    if (!path.length) { const goalCell=nearestFree(point); if (!connected(goalCell)||!connected(nearestFree(agent.item)))return false; path=[goalCell]; }
    agent.goal={ ...point,face,state };
    agent.path=path; agent.pathIndex=0; agent.state=state; agent.routeFailed=false;
    agent.speedTarget=state==='walk' ? 50+agent.random()*14 : state==='chase' ? (agent.guideTarget ? 170 : 68+agent.random()*10) : 0;
    return true;
  }
  function startCycle(agent,guaranteeWalk=false) {
    if (guaranteeWalk) {
      const origin=nearestFree(agent.item);
      const destination=[...nav.cells].map(id=>({ x:nav.minX+id%nav.cols*CELL,y:nav.minY+floor(id/nav.cols)*CELL }))
        .filter(p=>hypot(p.x-agent.item.x,p.y-agent.item.y) > CELL)
        .sort((a,b)=>hypot(a.x-agent.item.x,a.y-agent.item.y)-hypot(b.x-agent.item.x,b.y-agent.item.y));
      if (origin) for (const p of destination) {
        if (setRoute(agent,p,'walk')) { agent.nextAction='wander'; return; }
      }
    }
    if(routine&&!agent.guidePaused&&!agent.guideTarget&&!agent.guideRoute&&!agent.play&&!agent.chase){
      if(routine.phase==='meal'&&agent.lastMeal!==routine.slot){
        const spot=bowlFor(agent.item.id);
        if(spot&&setRoute(agent,spot.point,'walk',spot.heading,bowlPath(agent,spot.point))){
          agent.nextAction='eat';agent.mealSlot=routine.slot;agent.meal=true;return;
        }
      }
      if(routine.phase==='sleep'||routine.phase==='nap'){
        agent.nextAction=null;
        agent.state='down';agent.speed=agent.speedTarget=0;
        agent.until=agent.clock+24+agent.random()*20;return;
      }
    }
    if(agent.needs&&room?.needs&&!agent.play&&!agent.guideTarget&&!agent.guidePaused&&!agent.guideRoute&&!agent.chase){
      const intent=Traits.desire?.(agent.item.id,agent.needs);
      if(intent==='rest'){
        agent.state='down';agent.speed=agent.speedTarget=0;agent.until=agent.clock+14;return;
      }
      if(intent==='food'&&!routine){
        const bowl=bowlFor(agent.item.id);
        if(bowl&&setRoute(agent,bowl.point,'walk',bowl.heading,bowlPath(agent,bowl.point))){agent.nextAction='eat';agent.meal=true;return;}
      }
      if(intent==='play'&&agent.nextAction!=='zoomies'){
        agent.state='stretch';agent.until=agent.clock+2.3;agent.nextAction='zoomies';return;
      }
    }
    const pick=agent.random();
    const history=memory.get(agent.item.id)?.latestInteractions||[];
    const favoriteToy=rememberedToy(history,memory.get(agent.item.id)?.favoriteToy);
    const {x,y,id}=agent.item;
    if(x>=640&&x<=920&&y>=75&&y<=370&&!agent.play&&!agent.guideTarget&&!agent.guidePaused&&!agent.guideRoute&&!agent.chase){
      // A play bow followed by a short run, or a quieter scent investigation.
      const lively=room?.needs?Traits.personality?.(id).play>.8:id==='狗-2';
      if(agent.nextAction==='zoomies'){
        agent.nextAction=null;
        const point=chooseWander(agent);
        if(point&&setRoute(agent,point)){agent.speedTarget=119;agent.nextAction='investigate';return;}
      }
      const bowChance=favoriteToy==='球球' ? .28 : lively ? .19 : .11;
      if(pick<bowChance){
        agent.state='stretch';agent.speed=agent.speedTarget=0;
        agent.until=agent.clock+(lively?1.3:2);
        agent.nextAction='zoomies';
        if(globalThis.dispatchEvent&&globalThis.CustomEvent)
          globalThis.dispatchEvent(new CustomEvent('home3d:dog-cue',{detail:{id,action:'bow'}}));
        return;
      }
      const sniffChance=favoriteToy==='藏起的玩具' ? .45 : lively ? .32 : .39;
      if(pick<sniffChance){
        const point=chooseWander(agent);
        if(point&&setRoute(agent,point)){agent.speedTarget=42;agent.nextAction='investigate';return;}
      }
    }
    const companionResting=ds.some(other=>other!==agent&&['sit','down','stretch'].includes(other.state));
    if (pick < 0.10&&!companionResting) {
      agent.state='stretch';agent.speed=0;agent.speedTarget=0;agent.until=agent.clock+2.2+agent.random()*1.2;agent.nextAction=null;return;
    }
    if (pick < 0.52) {
      const spot=chooseRestSpot(agent);
      if (spot&&setRoute(agent,spot,'walk')) { agent.restSpot=spot; agent.nextAction='rest'; return; }
    }
    // Don't repeatedly divert a companion to the bowl for a random snack.
    // Scheduled meals and actual hunger are handled first, above.
    if (!routine&&pick < 0.82&&!(room?.life&&room.needs&&Traits.activity?.(room))) {
      const food=bowlFor(agent.item.id);
      if (food&&setRoute(agent,food.point,'walk',food.heading,bowlPath(agent,food.point))) { agent.nextAction='eat'; agent.meal=false; return; }
    }
    const wander=chooseWander(agent);
    if (wander&&setRoute(agent,wander,'walk')) { agent.nextAction='wander'; return; }
    agent.state='idle'; agent.speed=0; agent.speedTarget=0; agent.until=agent.clock+3;
  }
  // Called when a household cue changes, not on every frame. A valid centre
  // cell alone can leave a dog's muzzle inside a cabinet when it lies down.
  function restingCell(owner,ideal,exclude,agent,changing){
    const room=nav.rooms.find(r=>inPoly(owner.x,owner.y,r.points));
    const keepOut=new Set(),choices=[];
    // Exclude occupied cells from the entire approach. A dog already in a
    // clearance zone may step away, but cannot route any closer through it.
    const avoid=[owner,...exclude].map(q=>({q,range:q===owner?46:38,initial:dist2(q,agent.item)}));
    for(const id of nav.components?.[0]??[]){
      const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+floor(id/nav.cols)*CELL};
      if(avoid.some(({q,range,initial})=>dist2(q,p)<range**2&&dist2(q,p)<=initial))keepOut.add(id);
      if(dist2(owner,p)<52**2||dist2(owner,p)>(changing?186:135)**2||exclude.some(q=>dist2(q,p)<58**2)||
         room&&!inPoly(p.x,p.y,room.points))continue;
      const a=atan2(owner.y-p.y,owner.x-p.x);
      const fits=offset=>{
        const x=p.x+offset*cos(a),y=p.y+offset*sin(a);
        return freeAt(x,y)&&!nav.active.some(f=>hits(x,y,f,11));
      };
      if(fits(-14)&&fits(20))choices.push(p);
    }
    choices.sort((a,b)=>dist2(ideal,a)-dist2(ideal,b));
    for(const goal of choices){
      const path=findPath(agent.item,goal,keepOut);
      if(path.length||dist2(goal,agent.item)<CELL**2)return {goal,path};
    }
    return null;
  }
  // Only at the start of a quiet clip. A nest turns through the full
  // footprint; a stretch needs the front paws and nose clear ahead.
  function roomForClip(a,kind){
    const {x,y,angle=0}=a.item;
    if(kind==='nest')return !ds.some(b=>b!==a&&b.item.visible!==false&&!b.visit&&dist2(a.item,b.item)<60**2)&&
      !nav.active.some(f=>hits(x,y,f,39));
    if(kind!=='sniff'&&kind!=='stretch'&&kind!=='backStretch')return true;
    const reach=kind==='backStretch'?-30:34;
    const noseX=x+reach*cos(angle),noseY=y+reach*sin(angle);
    return !ds.some(b=>b!==a&&b.item.visible!==false&&!b.visit&&hypot(noseX-b.item.x,noseY-b.item.y)<30)&&
      free(cellOf({x:noseX,y:noseY}))&&!nav.active.some(f=>hits(noseX,noseY,f,10));
  }
  const life=lifeModule.household?.(model,ds,playPoint,setRoute,restingCell,roomForClip,options.seed||0);
  const companionPlan=createCompanionPlanner(ds,()=>nav,findPath,inPoly,segD,CELL);
  function finishGoal(agent) {
    if(agent.nextAction==='eat'&&room?.owner&&dist2(agent.item,room.owner)<58**2){
      agent.mealWaitAt={x:agent.item.x,y:agent.item.y};
      agent.path=[];agent.pathIndex=0;agent.nextAction=null;
      agent.state='stand';agent.speed=agent.speedTarget=0;agent.until=agent.clock+24;return;
    }
    if(standing&&room?.owner&&room.hour>=6&&room.hour<21&&dist2(agent.item,standing)<45**2&&!agent.play&&
      !['shelter','company','follow','welcome','meet','window'].includes(agent.life?.kind)&&
      ['eat','rest','life'].includes(agent.nextAction)){
      const spot=apart(agent,{x:agent.item.x,y:agent.item.y});
      if(spot&&dist2(spot,standing)>=58**2&&setRoute(agent,spot)){agent.nextAction='wander';return;}
      if(agent.life)life?.release?.(agent);
      agent.path=[];agent.pathIndex=0;agent.nextAction=null;agent.state='stand';agent.until=agent.clock+3;
      return;
    }
    if(social.finish(agent))return;
    if(agent.life&&agent.nextAction==='life'){life?.arrive?.(agent);return;}
    agent.path=[]; agent.pathIndex=0;
    if(agent.nextAction==='investigate'||(agent.nextAction==='wander'&&agent.clock>12)){
      agent.state='sniff';agent.speed=agent.speedTarget=0;agent.until=agent.clock+(agent.index?1.3:2.5);
    }else if (agent.nextAction==='rest') {
      if(agent.restSpot?.place)memory.record(agent.item.id,'休息',{place:agent.restSpot.place});
      const companionResting=ds.some(other=>other!==agent&&['sit','down','stretch'].includes(other.state));
      if(companionResting) { agent.state='stand';agent.until=agent.clock+2+agent.random()*2; }
      else { agent.state=agent.restState;agent.restState=agent.restState==='sit'?'down':'sit';agent.until=agent.clock+8+agent.random()*18; }
      agent.speed=0; agent.speedTarget=0;
    } else if (agent.nextAction==='eat') {
      if(agent.mealSlot){agent.lastMeal=agent.mealSlot;agent.mealSlot=null}
      agent.state='eat'; agent.speed=0; agent.speedTarget=0; agent.until=agent.clock+5+agent.random()*7;
    } else { agent.state='idle'; agent.speed=0; agent.speedTarget=0; agent.until=agent.clock+1.5+agent.random()*3; }
    agent.nextAction=null;
  }
  gridKey=JSON.stringify(items.filter(f=>f.category!=='dog').map(f=>[f.id,f.category,f.x,f.y,f.w,f.d,f.angle,f.elev,f.visible]));
  buildGrid(items);
  recoverInvalidAgents();
  for (const a of ds) startCycle(a,a.index===0);
  const poses=ds.map(a=>({ id: a.item.id,x: a.item.x,y: a.item.y,heading: a.item.angle||0,speed: 0,state: 'idle',phase: 0 }));
  // One short sniffing walk on the opening screen. No timer or play lock:
  // normal commands may take over immediately, including a workout or fetch.
  function exploreLounge(){
    for(const a of ds){
      const {x,y}=a.item;
      if(x<625||x>930||y<210||y>370)continue;
      const target=playPoint(a.index?{x:720,y:343}:{x:683,y:283});
      if(!target||hypot(x-target.x,y-target.y)<CELL)continue;
      const path=findPath(a.item,target);
      if(!path.length||path.some(p=>p.x<620||p.x>930||p.y<205||p.y>370))continue;
      if(setRoute(a,target))a.nextAction='investigate';
    }
  }
  // Play uses exactly the same clearance grid and waypoint follower as roaming.
  // Swept space for the kneeling owner, forearms and dog. Use the current
  // rotated footprints so moving furniture also moves the exclusion zone.
  function petClear(owner,dog){
    for(const f of items){
      if(f.category!=='daybed'&&f.category!=='lvtable')continue;
      for(let j=0;j<=10;j++){
        const u=j/10;
        if(hits(owner.x+(dog.x-owner.x)*u,owner.y+(dog.y-owner.y)*u,f,j<7?26:20))return false;
      }
    }
    return true;
  }
  /** Where she can sit within his hand's reach with room for him to go down: as near as may be to `near`. */
  function petSpot(owner,near,reach){
    const base=atan2(near.y-owner.y,near.x-owner.x);
    for(let k=0;k<=24;k++){
      const h=base+(k%2?1:-1)*ceil(k/2)*PI/12,p={x:owner.x+cos(h)*reach,y:owner.y+sin(h)*reach},q=playPoint(p);
      if(!q||abs(hypot(q.x-owner.x,q.y-owner.y)-reach)>=10||!petClear(owner,q))continue;
      let open=true;
      for(let i=1;i<9&&open;i++){
        const m={x:owner.x+(q.x-owner.x)*i/9,y:owner.y+(q.y-owner.y)*i/9},c=playPoint(m);
        open=!!c&&hypot(c.x-m.x,c.y-m.y)<=14.2;
      }
      if(open)return q;
    }
    return null;
  }
  function playPoint(p) {
    const cell=cellOf(p);
    const n=cell&&nav.componentOf?.get(cell.id)===0?cell:nearestNavigable(p);
    return n && {x:n.x,y:n.y};
  }
  function playEnd(token) {
    for(const a of ds) if(a.play&&(!token||a.play===token||Array.isArray(token)&&token.some(p=>p.id===a.item.id))){
      a.play=null;a.path=[];a.pathIndex=0;a.goal=null;a.speed=a.speedTarget=a.launchPrep=0;
      a.state='stand';a.until=a.clock+2;a.nextAction=null;
    }
  }
  // Something new begins: what she remembers of waiting for him belongs to the old errand.
  function freshWay(a){a.ownerStopSince=a.mealWaitAt=a.ownerSqueezeUntil=null;a.failedOwnerWaits=0;}
  function playCommand(id){
    const a=ds.find(d=>d.item.id===id);
    if(!a||a.guidePaused||a.guideTarget||a.guideRoute)return null;
    social.command(a);
    if(a.visit)a.visit.userExit=true;
    if(bout)endBout();
    freshWay(a);
    a.chase=null;a.nextAction=null;a.role=null;
    a.asked=false;a.want=0;   // the newer command replaces a sofa request
    return a;
  }
  function playMove(id,point,speed=110,token={}){
    const a=playCommand(id),target=point&&(point.entry?point:playPoint(point));
    if(!a||!target||!setRoute(a,target,'chase',null,target.entry&&bowlPath(a,target)))return false;
    if(expressive&&a.speed<1)a.launchPrep=.12;
    a.play=token;a.speedTarget=speed;return true;
  }
  // `token`: a caller that sent her with its own token keeps it, so its playEnd still finds her.
  function playHold(id,heading,state='stand',watchFetch=false,token){
    const a=playCommand(id);if(!a)return false;
    a.path=[];a.pathIndex=0;a.goal=null;a.speed=a.speedTarget=a.launchPrep=0;
    if(state==='eat'&&routine?.phase==='meal'&&!token?.care)a.lastMeal=routine.slot;
    // 'drink' is the same head-in-the-bowl pose, and no meal.
    a.play=Object.assign(token??{},{heading,watchFetch,drink:state==='drink'});a.state=state==='drink'?'eat':state;a.until=Infinity;return true;
  }
  // Standing still, head on one side, watching before joining in.
  function playConsider(id,heading){
    if(!playHold(id,heading))return false;
    ds.find(d=>d.item.id===id).play.consider=true;return true;
  }
  // A way the grid does not cover (the bathroom, dog_bath.js): walk the grid to `entry`, then the given points.
  function playGo(id,entry,then,speed,token={}){
    const a=playCommand(id);if(!a)return false;
    const to=entry&&playPoint(entry),first=to?findPath(a.item,to):[];
    if(to&&!first.length&&hypot(a.item.x-to.x,a.item.y-to.y)>30)return false;
    a.path=[...first,...then.map(p=>({x:p.x,y:p.y}))];a.pathIndex=0;a.goal=null;
    a.speed=0;a.speedTarget=speed;a.state='walk';a.until=Infinity;a.play=token;return true;
  }
  // A seat can leave a dog in a disconnected pocket of the coarse grid.
  // Move her to the closest point with a route before starting the walk.
  function playEnter(id,entry,then,speed,token={}){
    if(playGo(id,entry,then,speed,token))return true;
    const a=ds.find(d=>d.item.id===id),to=entry&&playPoint(entry);
    if(!a||!to)return false;
    let best=null,dist=Infinity;
    for(const radius of [25,50,75,100,150,200]){
      for(let i=0;i<16;i++){
        const angle=i*PI/8,p=playPoint({x:a.item.x+radius*cos(angle),y:a.item.y+radius*sin(angle)});
        if(!p)continue;
        const d=hypot(p.x-a.item.x,p.y-a.item.y);
        if(d>=dist||(!findPath(p,to).length&&hypot(p.x-to.x,p.y-to.y)>30))continue;
        best=p;dist=d;
      }
      if(best)break;
    }
    if(!best||!playHold(id,undefined,'stand',false,token))return false;
    playCarry(token,best);
    return playGo(id,to,then,speed,token);
  }
  // Change how a held dog waits, keeping the caller's token. `act` is a clip such as 'shake', timed from now.
  function playPose(token,{state,heading,act}){
    const a=ds.find(d=>d.play===token);if(!a)return false;
    if(state&&a.pathIndex>=a.path.length)a.state=state;
    if(heading!==undefined)token.heading=heading;
    if(act!==undefined){token.act=act;token.since=a.clock;}
    return true;
  }
  // In his arms (dog_carry.js): she is wherever he holds her, and the night's call home does not take her.
  function playCarry(token,at){
    const a=ds.find(d=>d.play===token);if(!a)return false;
    a.path=[];a.pathIndex=0;a.calm=null;a.item.x=at.x;a.item.y=at.y;
    if(at.heading!==undefined)a.item.angle=token.heading=at.heading;
    const pose=poses[a.index];pose.x=at.x;pose.y=at.y;
    return true;
  }
  // Taken from his arms by another command: she starts it from open floor.
  function playGround(id){
    const a=ds.find(d=>d.item.id===id),q=a&&playPoint(a.item);
    if(q&&hypot(a.item.x-q.x,a.item.y-q.y)>22){a.item.x=q.x;a.item.y=q.y;}
  }
  // 迎接 (dog_care.js): a held or running dog wags hard and looks up at him; release lets her go.
  function playGreet(id,focus,act){
    const a=ds.find(d=>d.item.id===id),p=a?.play;if(!p)return;
    p.greet=true;p.focus=focus;
    if(act!==undefined&&p.act!==act){p.act=act;p.since=a.clock;}
  }
  function playRelease(id){const p=ds.find(d=>d.item.id===id)?.play;if(p?.greet)playEnd(p);}
  // Voice tricks: sit / down hold in place, spin = two little hops 「蹦蹦」 while turning one full circle.
  function playTrick(id,kind,more){
    const a=playCommand(id);if(!a)return null;
    a.path=[];a.pathIndex=0;a.goal=null;a.speed=a.speedTarget=0;
    const from=a.item.angle||0,token={heading:from,trick:kind,start:a.clock,from,done:false,...more};
    a.play=token;a.state=kind==='spin'?'stand':kind;a.until=Infinity;
    return token;
  }
  // A high leap: gather, up and half round, land on bent legs; twice.
  function leapStep(a,pose){
    const t=a.play,age=a.clock-t.start,ONE=1.2,n=min(1,floor(age/ONE)),s=age-n*ONE;
    const u=clamp((s-.35)/.5,0,1),air=age<2*ONE&&u>0&&u<1,down=age<2*ONE&&!air;
    a.item.angle=wrap(t.from+TAU*(n+u*u*(3-2*u))/2);t.heading=a.item.angle;
    pose.elevation=air?t.leap*sin(PI*u):0;
    pose.airborne=air;pose.flight=air?u:0;
    pose.sofa=down?'crouch':null;pose.load=down?(u<1?min(1,s/.25):1-(s-.85)/.35):0;
    if(age>=2*ONE&&!t.done){t.done=true;pose.flight=0;}
  }
  function trickStep(a,pose){
    if(a.play.leap)return leapStep(a,pose);
    const t=a.play,age=a.clock-t.start,SPIN=1.6;
    const f=min(1,age/SPIN),turn=f*f*(3-2*f);
    a.item.angle=wrap(t.from+TAU*turn);t.heading=a.item.angle;
    const u=(age%(SPIN/2))/(SPIN/2),air=f<1&&u<.6;
    pose.elevation=air?6.5*sin(PI*u/.6):0;
    pose.airborne=air;pose.flight=air?u/.6:0;
    if(f>=1&&!t.done){t.done=true;pose.flight=0;}
  }
  function rebuild(nextItems,moved=new Set()) {
    for(const a of ds)freshWay(a);
    const oldPoses=new Map(poses.map(p=>[p.id,{...p}]));
    duet.cancel();
    workout?.stop?.(poses);
    for(const a of ds)if(a.play?.layoutSensitive)playEnd(a.play);
    items=nextItems||[];
    const dogsNow=items.filter(f=>f.category==='dog');
    const byId=new Map(ds.map(a=>[a.item.id,a]));
    ds.splice(0,ds.length,...dogsNow.map((d,index)=>{
      const a=byId.get(d.id)||{ item: d,index,random: seeded(d.id),path: [],pathIndex: 0,goal: null,state: 'idle',speed: 0,speedTarget: 0,phase: 0,clock: 0,until: 0,restSpot: null,restState: index % 2 ? 'down' : 'sit',chase: null,routeFailed: false };
      a.item=d; a.index=index; return a;
    }));
    if (bout) { bout.leader.chase=null; bout.follower.chase=null; bout.leader.role=null; bout.follower.role=null; bout=null; }
    nextBoutAt=max(nextBoutAt,...ds.map(a=>a.clock+15));
    const obstacleKey=JSON.stringify(items.filter(f=>f.category!=='dog').map(f=>[f.id,f.category,f.x,f.y,f.w,f.d,f.angle,f.elev,f.visible]));
    if (!nav||obstacleKey!==gridKey) { gridKey=obstacleKey; buildGrid(items); }
    const supported=(a,visit)=>{
      const item=items.find(f=>f.id===visit?.itemId&&f.visible!==false);
      if(!item||!visit.seat)return false;
      const spot=visit.bed?bedPlace(item,a.index):
        sofaSeats(item,model.version).find(s=>s.key===visit.key);
      return !!spot&&hypot(spot.seat.x-visit.seat.x,spot.seat.y-visit.seat.y)<.01&&
        abs(spot.height-visit.height)<.01;
    };
    const preserved=new Set();
    for(const a of ds){
      if(moved.has(a.item.id)||a.item.visible===false){
        a.visit=a.reserved=null;a.path=[];a.pathIndex=0;a.goal=null;
        if(a.item.visible===false){
          if(a.play)playEnd(a.play);
          a.guidePaused=false;a.guideTarget=a.guideRoute=a.chase=null;
        }
        continue;
      }
      if(a.visit&&supported(a,a.visit)){preserved.add(a);continue;}
      if(a.visit){
        a.visit=a.reserved=null;a.path=[];a.pathIndex=0;a.goal=null;
        if(a.play)playEnd(a.play);
        continue;
      }
      if(!a.visit&&a.play&&(!a.path.length||a.path.slice(a.pathIndex).every(p=>free(cellOf(p))))&&
        free(cellOf(a.item))){preserved.add(a);continue;}
      if(a.play)playEnd(a.play);
      a.visit=null;
      if(a.reserved&&supported(a,a.reserved)){preserved.add(a);continue;}
      a.reserved=null;
      const here=cellOf(a.item);
      if(a.pathIndex<a.path.length&&free(here)&&nav.componentOf.get(here.id)===0&&
        a.path.slice(a.pathIndex).every(p=>free(cellOf(p))))preserved.add(a);
    }
    recoverInvalidAgents(preserved);
    for (const a of ds) {
      if(preserved.has(a))continue;
      a.path=[]; a.goal=null; a.speed=0; a.speedTarget=0; startCycle(a,a.index===0);
    }
    poses.length=0;
    for (const a of ds) poses.push(preserved.has(a)&&oldPoses.has(a.item.id)?oldPoses.get(a.item.id):
      { id:a.item.id,x:a.item.x,y:a.item.y,heading:a.item.angle||0,speed:0,state:a.state,phase:a.phase });
  }
  function setChaseTarget(dogId,target) {
    const a=ds.find(x=>x.item.id===dogId); if (!a) return false;
    if(a.play)return false;
    if(target&&room?.owner&&dist2(target,room.owner)<1){
      const dx=a.item.x-target.x,dy=a.item.y-target.y,d=hypot(dx,dy)||1;
      target={x:target.x+dx/d*60,y:target.y+dy/d*60};
    }
    a.chase = target&&!a.asked ? { x: target.x, y: target.y } : null; return true;   // a sofa request beats following him
  }
  function clearChaseTarget(dogId) { return setChaseTarget(dogId,null); }
  function setGuideTarget(dogId,target) {
    const a=ds.find(x=>x.item.id===dogId); if (!a) return false;
    freshWay(a);
    if(target){if(bout)endBout();playEnd();}
    a.guideTarget=target ? {x:target.x,y:target.y}:null;
    a.chase=a.guideTarget ? {...a.guideTarget}:null;
    return true;
  }
  function clearGuideTarget(dogId) { return setGuideTarget(dogId,null); }
  function findDogPath(dogId,target) {
    const a=ds.find(x=>x.item.id===dogId); if(!a||!target)return [];
    const start=nearestFree(a.item),path=findPath(a.item,target);
    return start?[{x:a.item.x,y:a.item.y},...path.map(p=>({x:p.x,y:p.y}))]:[];
  }
  function pointOnGuide(a,distance) {
    const r=a.guideRoute; if(!r?.length)return null;
    for(let i=1;i<r.length;i++){const p=r[i-1],q=r[i],d=hypot(q.x-p.x,q.y-p.y);if(distance<=d)return{x:p.x+(q.x-p.x)*distance/(d||1),y:p.y+(q.y-p.y)*distance/(d||1)};distance-=d;}
    return {...r.at(-1)};
  }
  function setGuideRoute(dogId,route,progress=0) {
    const a=agents.find(x=>x.item.id===dogId); if(!a)return false;
    freshWay(a);
    if(!Array.isArray(route)||!route.length){a.guideRoute=null;a.guideProgress=0;a.guideDistance=0;a.speed=0;a.speedTarget=0;return true;}
    if(a.visit)a.visit.userExit=true;
    if(bout)endBout();
    playEnd();
    a.guideRoute=route.map(p=>({x:p.x,y:p.y}));
    // Start from the closest projection so a dog joining the shared route never jumps.
    let offset=0,best=Infinity,along=0;
    for(let i=1;i<a.guideRoute.length;i++){const p=a.guideRoute[i-1],q=a.guideRoute[i],dx=q.x-p.x,dy=q.y-p.y,l=dx*dx+dy*dy,t=clamp(((a.item.x-p.x)*dx+(a.item.y-p.y)*dy)/(l||1),0,1),d=(a.item.x-p.x-dx*t)**2+(a.item.y-p.y-dy*t)**2;if(d<best){best=d;along=offset+sqrt(l)*t;}offset+=sqrt(l);}
    a.guideDistance=along;a.guideProgress=max(along,Number(progress)||0);a.guidePaused=true;a.guideTarget=null;a.chase=null;a.path=[];a.pathIndex=0;a.goal=null;a.speed=0;a.speedTarget=75;a.state='walk';a.until=Infinity;return true;
  }
  function setGuideProgress(dogId,progress) { const a=ds.find(x=>x.item.id===dogId);if(!a||!a.guideRoute)return false;a.guideProgress=max(a.guideDistance,Number(progress)||0);return true; }
  function tripGoal(id,points,avoid){
    const goal=findRoomGoal(id,points,avoid);
    if(goal||indoorTrips)return goal;
    // The coarse roaming grid omits interior door thresholds. Connect them
    // only when a requested destination needs one, retaining all obstacles.
    indoorTrips=true;
    buildGrid(items);
    return findRoomGoal(id,points,avoid);
  }
  function findRoomGoal(dogId,points,avoid) {
    const agent=ds.find(a=>a.item.id===dogId);
    if (!agent||!Array.isArray(points)||points.length < 3||!nav?.componentOf) return null;
    if (!nearestFree(agent.item)) return null;
    const center=points.reduce((sum,p)=>({x:sum.x+p[0]/points.length,y:sum.y+p[1]/points.length}),{x:0,y:0});
    let best=null,bestScore=Infinity;
    for (const id of nav.components[0]||[]) {
      const gx=id % nav.cols,gy=floor(id/nav.cols);
      const x=nav.minX+gx*CELL,y=nav.minY+gy*CELL;
      if (!inPoly(x,y,points)||(avoid&&dist2(avoid,{x,y})<65**2)) continue;
      const score=(x-center.x) ** 2+(y-center.y) ** 2;
      if (score < bestScore) { best={x,y}; bestScore=score; }
    }
    return best;
  }
  function pauseDog(dogId) {
    playEnd();
    const a=ds.find(x=>x.item.id===dogId); if (!a) return false;
    a.guidePaused=true;
    a.guideTarget=null; a.guideRoute=null; a.guideProgress=0; a.guideDistance=0;
    a.chase=null; a.path=[]; a.pathIndex=0; a.goal=null;
    a.speed=0; a.speedTarget=0; a.state='idle'; a.until=Infinity;
    return true;
  }
  function resumeDog(dogId) {
    const a=ds.find(x=>x.item.id===dogId); if (!a) return false;
    a.guidePaused=false; a.guideTarget=null; a.chase=null;
    if (a.until===Infinity) { a.until=a.clock; a.state='idle'; }
    return true;
  }
  function startBout() {
    if (ds.length < 2||bout||ds.some(a=>a.guidePaused||a.guideTarget)) return;
    const leader=ds[nextLeader % 2],follower=ds[(nextLeader+1) % 2];
    const destination=chooseWander(leader);
    if (!destination||!setRoute(leader,destination,'chase')) { nextBoutAt += 8; return; }
    leader.speedTarget=92+leader.random()*17;
    leader.nextAction='bout-lead';
    leader.role='lead'; follower.role='follow';
    follower.chase={ x:destination.x,y:destination.y };
    follower.state='idle'; follower.until=0;
    bout={ leader,follower,destination,started:max(...ds.map(a=>a.clock)),elapsed:0 };
    nextLeader++;
  }
  function endBout() {
    if (!bout) return;
    for (const a of [bout.leader,bout.follower]) {
      if (a.guideTarget) {
        a.path=[]; a.pathIndex=0; a.goal=null; a.speed=0; a.speedTarget=0;
        a.state='idle'; a.role=null; continue;
      }
      a.chase=null; a.path=[]; a.pathIndex=0; a.goal=null; a.speed=0; a.speedTarget=0;
      a.state='stand'; a.until=a.clock+8+a.random()*8; a.nextAction=null; a.role=null;
    }
    bout=null; nextBoutAt=max(...ds.map(a=>a.clock))+35;
  }
  // Keep virtual couch positions separate from the pathfinding grid. Only the
  // indoor renderer enables visits; travel and guide brains stay ground-based.
  const tvWall=model.openings?.find(o=>o.type==='tvwall');
  const watchTV=watchTogether(tvWall);
  const screen=tvWall&&{x:(tvWall.x0+tvWall.x1)/2,y:(tvWall.y0+tvWall.y1)/2};
  const social=createDogSocial(ds,companionPlan,setRoute,a=>life?.release?.(a),
    tvWall&&{x:tvWall.x0+tvWall.t/2+12.8,y:tvWall.y0-130},
    (items||[]).filter(f=>['sofa','daybed'].includes(f.category)),options.seed||0);
  const lounge=model.rooms?.find(r=>r.name?.startsWith('客廳'));
  // An explicit request bypasses only the spontaneous nap lottery.
  // The household scenes hold the dogs at their bowls or beside him; a request comes first.
  // A voice sit / come that is only lingering (`soft`) gives way to the next command.
  const held=a=>!!a.play&&!a.play.life&&!a.play.soft;
  // A festival invitation may wake an unclaimed sleeper. Let the normal
  // visit descent finish before the caller requests a floor route.
  function wakeForGather(id){
    const a=ds.find(d=>d.item.id===id);
    if(!a?.visit||a.visit.phase!=='sleep'||a.asked||a.reserved||a.play ||
      a.life||a.guidePaused||a.guideTarget||a.guideRoute||room?.busy) return false;
    a.visit.userExit=true;
    a.visit.leaving=true;
    return true;
  }
  function requestSofa(id){
    const a=ds.find(d=>d.item.id===id);
    if(a?.nextAction==='pair')duet.cancel();
    if(!a||!room||room.busy||a.life?.kind==='shelter'||ds.some(d=>d.item.visible!==false&&(held(d)||d.guidePaused||d.guideTarget||d.guideRoute)))return;
    if(a.life)life?.release?.(a);   // he asked: stop keeping him company at the desk, or grooming
    if(bout)endBout();   // a request also ends their own game
    a.chase=null;
    if(a.play){a.play=null;a.path=[];a.pathIndex=0;a.goal=null;}
    a.matStay=false;a.asked=true;
    if(room.ownerActivity?.id==='sleep')a.askedUp=true;   // he sits up for her to get up behind him
    // Off a chair first; on its way down but not yet off, turn back.
    if(a.reserved?.chair){a.reserved=null;a.path=[];a.goal=a.nextAction=null;a.state='idle';a.until=a.clock;}
    if(a.visit?.chair)a.visit.leaving=true;
    else if(a.visit?.leaving&&a.visit.phase!=='downhill'){a.visit.leaving=a.visit.quickExit=false;a.visit.duration+=60;}
    // A place may only come free in a moment (a dog landing, him shifting): keep trying.
    a.want=a.clock+50;
    const seek=()=>{if(!a.visit&&!a.reserved&&!a.matStay)sofaStep(a,{},0,false,true);};
    seek();
    const up=()=>a.visit&&(!a.visit.chair||a.visit.dayFallback)&&!a.visit.leaving,settled=()=>up()&&['sleep','watch','perch'].includes(a.visit.phase);
    return {
      reason:'沙發上的位置都被佔住了，請等主人起身再試',
      get destination(){return a.matStay?'地板':a.visit?.chair?'扶手椅':'沙發';},
      get state(){
        if(settled()||a.matStay&&a.state==='down'){a.want=0;return 'done';}
        if(up()||a.reserved)return 'running';
        if(!(a.clock<a.want)){a.want=0;return 'fail';}
        seek();return 'running';
      },
      cancel(){
        a.want=0;a.matStay=false;
        // A dog already settled up there stays.
        if(a.reserved){a.reserved=null;a.path=[];a.goal=a.nextAction=null;a.state='idle';a.until=a.clock;}
        else if(a.visit&&!settled())a.visit.leaving=true;
      }
    };
  }
  // Something in the flat makes them raise their heads for a moment (his phone ringing).
  function lookUp(at,seconds=3){for(const a of ds)a.notice={at:{x:at.x,y:at.y,height:at.height??150},until:a.clock+seconds};}
  const street=model.openings?.find(o=>o.style==='living_street');
  const outlook=street&&{x:(street.x0+street.x1)/2,y:(street.y0+street.y1)/2};
  // Move a floor companion out of the run-up before committing to a jump.
  // The route is walked normally and keeps the approaching dog's body clear.
  function clearRunUp(hopper,b,from,to,at=hopper.item){
    if(b.visit||b.reserved||b.play||b.chase||b.asked||b.guideRoute||b.guidePaused||
       b.state==='eat'||b.nextAction==='eat'||b.item.visible===false)return false;
    if(b.pathIndex<b.path.length&&b.goal&&
      segD(b.goal.x,b.goal.y,from.x,from.y,to.x,to.y)>=65)return null;
    if(hopper.clearAt>hopper.clock)return null;
    hopper.clearAt=hopper.clock+1;
    const line=p=>segD(p.x,p.y,from.x,from.y,to.x,to.y);
    const keepOut=new Set(),spots=[];
    for(const id of nav.components[0]||[]){
      const p={x:nav.minX+(id%nav.cols)*CELL,y:nav.minY+floor(id/nav.cols)*CELL};
      if(dist2(p,at)<42**2&&dist2(p,b.item)>CELL**2)keepOut.add(id);
      if(line(p)>=85&&dist2(p,from)>=85**2&&dist2(p,at)>=60**2)
        spots.push({p,d:dist2(p,b.item)});
    }
    spots.sort((a,c)=>a.d-c.d);
    for(const {p} of spots.slice(0,24)){
      const path=findPath(b.item,p,keepOut);
      if(!path.length)continue;
      social.cancel(b);life?.release?.(b);
      if(!setRoute(b,p,'walk',null,path))return false;
      b.nextAction=null;b.waitRetry=b.clock+5;
      return true;
    }
    return false;
  }
  function sofaStep(a,pose,dt,blocked,req=false){
    pose.sofa=null;pose.loaf=false;pose.elevation=0;pose.airborne=false;pose.seatKey=null;pose.jump=null;
    const day=room?.hour>=6&&room.hour<21&&['tv','read','pad'].includes(room.ownerScene||room.ownerActivity?.id)&&'客廳-2';
    const inFlight=ds.some(b=>b!==a&&b.visit&&!b.visit.waiting&&['jump','downhill'].includes(b.visit.phase));
    const tvOwner=room?.needs&&(Traits.activity?.(room)==='tv'||day)?room.ownerActivity:null;
    // Told to come up, a dog may sit closer to him than it would choose to by itself.
    const ask=req||a.asked,him=ask&&(room?.ownerActivity||room?.owner);
    const squeeze=slot=>!slot.chair&&him&&dist2(him,slot.seat)>=40**2;
    const beside=slot=>tvOwner&&!slot.chair&&dist2(tvOwner,slot.seat)>=54**2&&dist2(tvOwner,slot.seat)<=155**2;
    const occupied=slot=>(slot.itemId===room?.seatItemId&&!beside(slot)&&!squeeze(slot))||slot.chair&&items.some(o=>
      o.id!==slot.itemId&&o.visible!==false&&o.category!=='dog'&&
      (o.elev||0)<slot.height+45&&(o.elev||0)+o.h>slot.height-1&&
      hits(slot.seat.x,slot.seat.y,o,13));
    if(!a.visit&&!a.reserved&&(!room||room.tuckIn&&!a.asked&&(room.hour>=20.95||room.hour<6)))return false;
    // The other dog's place, or too near it for two bodies.
    const lain=seat=>ds.some(b=>b!==a&&b.visit&&dist2(b.visit.seat,seat)<50**2);
    const taken=seat=>lain(seat)||ds.some(b=>b!==a&&b.reserved&&dist2(b.reserved.seat,seat)<50**2);
    const near=seat=>him?dist2(him,seat)<40**2:tvOwner?dist2(tvOwner,seat)<54**2:room?.owner&&dist2(room.owner,seat)<95**2;
    if(a.settleUntil>a.clock||a.waitForDrop&&ds.some(b=>b!==a&&b.visit?.phase==='downhill')){
      Object.assign(pose,{state:'stand',x:a.item.x,y:a.item.y,speed:0,heading:a.item.angle});
      return true;
    }
    a.waitForDrop=false;
    // Bedtime 21:00–06:00 (owner 12/21): the dogs go to the sofa and sleep there until morning.
    const bedtime=!!room&&(room.hour>=21||room.hour<6);
    if(day&&a.visit?.key===day+':1')a.visit.leaving=true;
    if(day&&a.reserved?.key===day+':1'){
      a.reserved=null;a.path=[];a.goal=a.nextAction=null;a.state='idle';
    }
    if(a.visit)a.visit.careful??=a.item.id==='狗-2';   // 莎拉 weighs a jump first
    if(a.visit?.bed){
      let wait=a.visit.phase==='crouch'&&lain(a.visit.seat);
      // Taken: she goes to a free place.
      if(wait&&!room.ownerActivity&&(!a.play||a.play.life)){
        const {visit,play}=a;a.visit=a.play=null;
        sofaStep(a,pose,0,false,true);
        if(a.reserved)return false;
        a.visit=visit;a.play=play;
      }
      // companions decides when this one gets up; both may get down at once, each to its own cell.
      const next=visitPose(a.visit,dt,false,false,a.visit.phase==='crouch'&&(wait||inFlight));
      if(next){Object.assign(pose,next);return true;}
      a.item.angle=a.visit.landing+PI;
      a.visit=null;a.retry=a.clock+45;
      if(!a.play){a.state='idle';a.until=a.clock;}
      return false;
    }
    if(a.visit){
      const v=a.visit;
      if(v.leaving&&(a.asked||a.play||a.guideRoute||a.guideTarget))v.userExit=true;
      if(blocked&&ds.some(b=>b!==a&&b.visit))v.quickExit=true;
      // The take-off line is already committed during a leap. Replanning
      // its origin here would teleport the dog across the room.
      const avoid=(wayN>1&&room?.ownerPath?.length||v.dropAt&&room?.owner)&&
        !['crouch','jump'].includes(v.phase)&&!v.startedDrop&&
        !dropOK(v.seat,v.from);
      if(v.phase!=='jump'&&!v.startedDrop&&!v.exitChecked&&(v.userExit||v.quickExit||avoid)&&(!avoid||a.clock>=(v.avoidAt||0))){
        const f=items.find(f=>f.id===v.itemId);
        if(!avoid)v.exitChecked=true;else v.avoidAt=a.clock+.5;
        if(f)v.support={x:f.x,y:f.y,w:f.w,d:f.d,angle:f.angle||0};
        if(f&&['daybed','sofa'].includes(f.category)){
          let best=null,score=avoid?Infinity:hypot(v.from.x-v.seat.x,v.from.y-v.seat.y);
          for(let x=v.seat.x-120;x<=v.seat.x+120;x+=5)for(let y=v.seat.y-120;y<=v.seat.y+120;y+=5){
            const p=playPoint({x,y});
            if(!p||hits(p.x,p.y,f,32))continue;
            if(avoid&&!dropOK(v.seat,p))continue;
            const d=hypot(p.x-v.seat.x,p.y-v.seat.y);
            if(d>=score||d<35||ds.some(b=>b!==a&&b.visit&&dist2(p,b.visit.from)<45**2))continue;
            let lip=null,clear=true;
            for(let t=0;t<=20;t++){
              const u=t/20,xx=p.x+(v.seat.x-p.x)*u,yy=p.y+(v.seat.y-p.y)*u;
              if(lip===null&&hits(xx,yy,f,0))lip=d*u;
              if(nav.active.some(o=>o!==f&&hits(xx,yy,o,5))){clear=false;break;}
            }
            if(clear&&lip!==null){best={p,d,lip};score=d;}
          }
          if(best){
            // The grid cell is only a navigation anchor. Move the landing
            // along the same clear line to the nearest supported stance.
            for(const margin of [18,2]){
              let trimmed=false;
              for(let trim=12;trim>=.5;trim-=.5){
                const p={x:best.p.x+(v.seat.x-best.p.x)*trim/best.d,
                  y:best.p.y+(v.seat.y-best.p.y)*trim/best.d};
                if(freeAt(p.x,p.y)&&!hits(p.x,p.y,f,32)&&
                  !nav.active.some(o=>o!==f&&hits(p.x,p.y,o,margin))&&(!avoid||dropOK(v.seat,p))){
                  best.p=p;best.d-=trim;best.lip=max(0,best.lip-trim);trimmed=true;break;
                }
              }
              if(trimmed)break;
            }
            v.from=best.p;v.run=best.d;v.lip=best.lip;
            v.landing=atan2(v.seat.y-v.from.y,v.seat.x-v.from.x);
            v.newExit=true;
          }
        }
      }
      // No sitting up for TV at bedtime: a watcher lies down where it is.
      if(bedtime&&v.watch){v.watch=false;if(v.phase==='watch'){v.phase='sleep';v.age=0;}}
      if(bedtime&&!v.chair&&v.phase==='sleep')v.duration=max(v.duration,v.age+60);
      if(v.phase==='sleep'&&v.age>5&&!blocked&&!v.leaving)v.slept=true;
      // His hand crosses the daybed launch path as the remote goes back.
      // Wait on the cushion until he clears it. A command still wins.
      if(!blocked&&v.bedAngle!=null&&(v.phase==='watch'||v.phase==='sleep')){
        if(room?.stowingRemote)v.waitForRise=a.clock;
        if(v.waitForRise!=null){
          // Allow the rise and first stride, then check both ends of the
          // jump. A stationary owner nearby must not hold her indefinitely.
          const since=a.clock-v.waitForRise;
          if(since<1.4||since<4&&(near(v.seat)||near(v.from))){
            const hold=visitPose(v,0,false,true,false);
            if(hold){Object.assign(pose,hold);return true;}
          }
          v.leaving=true;
        }
      }
      // He is close to the straight way down: take it a little further from him. Settled before it starts.
      if(v.phase!=='downhill'||!v.startedDrop){
        const by=room?.ownerActivity?.id==='sleep'?null:room?.ownerActivity||room?.owner,f=v.from,t=v.seat,vx=t.x-f.x,vy=t.y-f.y,len=hypot(vx,vy)||1;
        v.swerve=null;
        if(by){
          const k=min(1,max(0,((by.x-f.x)*vx+(by.y-f.y)*vy)/(len*len)));
          const near=min(v.dropAt?48:24,(v.dropAt?80:52)-hypot(by.x-f.x-vx*k,by.y-f.y-vy*k));
          const side=(by.x-f.x)*-vy+(by.y-f.y)*vx>0?-1:1;
          if(near>0)v.swerve={x:-vy/len*side*near,y:vx/len*side*near};
        }
      }
      const dropBusy=v=>ds.some(b=>b!==a&&b.visit&&!b.visit.waiting&&
        (b.visit.phase==='jump'||b.visit.phase==='downhill'&&
          (!(v.fastDescent&&b.visit.fastDescent)||!canOverlapDrop(v,b.visit))))||
        // Down only onto free floor (off the sofa unless called): the other one is sent aside, unless lying there. Never held for over 6 s.
        (v.chair||!a.asked&&!v.fastDescent&&!a.play)&&a.clock-(v.blockedAt??=a.clock)<6&&ds.some(b=>b!==a&&!b.visit&&b.item.visible!==false&&
          segD(b.item.x,b.item.y,v.seat.x,v.seat.y,v.from.x,v.from.y)<45&&(b.state==='down'||clearRunUp(a,b,v.from,v.seat,v.seat),true));
      // Let him pass the landing before committing to the drop.
      if(wayN>1&&room?.ownerPath?.length&&!dropOK(v.seat,v.from))v.dropAt??=a.clock;
      // Also on the very frame it turns to get down.
      const next=visitPose(v,dt,blocked||near(v.seat)||occupied(v),room?.tv,
        v.phase==='crouch'?inFlight||!!(room?.owner&&
          !launchOK(v.from,v.seat)&&a.clock-(v.upAt??=a.clock)<4):v=>dropBusy(v)||!!(v.dropAt&&a.clock-v.dropAt<4&&!dropOK(v.seat,v.from)));
      if(next){
        Object.assign(pose,next);
        if(next.sofa==='sleep')watchTV(room,pose,v);
        if(next.sofa==='street'){
          pose.activity='street';pose.focus=outlook;
          if(v.age>=v.barkAt){
            v.barkAt=Infinity;
            room?.onStreetBark?.(a.item.id);
          }
        }
        return true;
      }
      if(v.newExit){
        a.item.x=v.from.x;a.item.y=v.from.y;a.turnFromExit=true;
        if(a.goal){const goal=a.goal;setRoute(a,goal,goal.state||'chase',goal.face);}
      }
      a.item.angle=v.landing+PI;
      // Let the second dog clear the landing zone before resuming a recall.
      if(v.quickExit)a.waitForDrop=true;
      if(!blocked&&tvOwner&&!v.chair&&v.phase==='downhill'){
        a.leaveSeat={from:v.from,seat:v.seat,itemId:v.itemId,until:a.clock+8};
      }
      a.woke=!!(v.slept&&!blocked&&!v.leaving&&!a.asked);
      a.preferChair=!v.chair;
      a.visit=null;a.retry=a.clock+45;
      if(!a.play&&!a.guideRoute&&!a.guidePaused&&!a.chase){
        a.state='idle';a.until=a.clock+(a.woke||a.leaveSeat?.until>a.clock ? .5 : 0);
      }
      return sofaStep(a,pose,0,blocked);
    }
    if(a.reserved){
      if(tvOwner)for(const b of ds)if(b!==a&&!b.visit&&
        segD(b.item.x,b.item.y,a.goal?.x??a.item.x,a.goal?.y??a.item.y,a.reserved.seat.x,a.reserved.seat.y)<60){
        clearRunUp(a,b,a.goal||a.item,a.reserved.seat);
      }
      if(blocked||near(a.reserved.seat)||occupied(a.reserved)||lain(a.reserved.seat)){
        a.reserved=null;
        if(a.nextAction==='sofa'){
          a.path=[];a.goal=null;a.nextAction=null;a.state='idle';a.until=a.clock;
        }
      }else if(!a.path.length&&(!a.goal||dist2(a.item,a.goal)>30**2)){
        // Turned aside on the way: no leap from wherever that left her.
        a.reserved=null;a.goal=a.nextAction=null;a.state='idle';a.retry=a.clock+3;
      }else if(!a.path.length&&!a.asked&&!a.play&&!a.guideRoute&&!launchOK(a.item,a.reserved.seat)){
        a.reserved=null;a.goal=a.nextAction=null;a.state='idle';a.retry=a.clock+3;
      }else if(!a.path.length&&dist2(a.item,a.reserved.seat)<a.reserved.least**2){
        // Too close: the leap would go through the chair.
        a.reserved=null;a.goal=a.nextAction=null;a.state='idle';a.until=a.clock;
      }else if(!a.path.length){
        a.visit=beginVisit(a.reserved,a.item,a.random,!bedtime&&!tvOwner&&room.tv,screen);
        a.visit.careful=a.item.id==='狗-2';
        a.reserved=null;
        return sofaStep(a,pose,0,false);
      }
      return false;
    }
    if(blocked||a.play||!lounge||a.item.visible===false||(!ask&&!bedtime&&a.clock<(a.retry??(5+6*a.index)))||
       (!req&&(a.nextAction==='eat'||a.state==='eat'))||ds.some(b=>b.reserved||b.visit&&['crouch','jump','downhill'].includes(b.visit.phase)))return false;
    a.retry=a.clock+(bedtime?4:18+a.random()*18);
    const hour=room.hour,quiet=hour>=19||hour<6||hour>=13&&hour<15;
    if(!req&&!bedtime&&!tvOwner&&a.random()>=(room.needs&&a.needs?.rest>.58?.89:quiet?.68:.21)*(globalThis.__season?.sofa??1))return false;
    // Rotate opts after a visit. Start on the familiar sofa during naps.
    const mate=day&&ask&&ds.find(b=>b!==a&&b.visit?.key===day+':0'&&!b.visit.dayFallback);
    if(mate){mate.visit.leaving=true;return false;}
    const opts=nav.active.flatMap(f=>sofaSeats(f,model.version,f.id===day)
      .filter(s=>!day||(f.id===day?s.key.endsWith(':0'):!ask||f.category==='armchair')).map(slot=>({slot,f})));
    const pref=a.preferChair??(!quiet&&a.index===1);
    opts.sort((a,b)=>ask&&day?Number(b.f.id===day)-Number(a.f.id===day):
      Number(!!b.slot.chair===pref)-Number(!!a.slot.chair===pref));
    const observe=room.dogLife&&outlook&&!tvOwner&&!room.tv&&hour>=6&&hour<19;
    if(!ask&&observe&&(!standing||a.preferChair!==false))opts.sort((a,b)=>dist2(a.slot.seat,outlook)-dist2(b.slot.seat,outlook));
    for(const {slot,f} of opts){
      if((ask||bedtime)&&slot.chair&&!(ask&&day&&f.category==='armchair'))continue;
      // He is lying on it: the only places there are the two beside him (life_night.js).
      if(room.ownerActivity?.id==='sleep'&&slot.itemId===room.ownerActivity.itemId)continue;
      if(observe&&slot.chair&&dist2(slot.seat,outlook)<145**2){
        slot.street=outlook;
        slot.barkAt=a.random()<(a.index?.24:.65)?4+a.random()*7:Infinity;
      }
      if(tvOwner&&!beside(slot)&&!(ask&&squeeze(slot))&&!(day&&ask&&f.category==='armchair'))continue;
      if(!slot.chair&&!inPoly(f.x,f.y,lounge.points))continue;
      if(occupied(slot))continue;
      if(near(slot.seat)||taken(slot.seat)||ds.some(b=>b.visit?.key===slot.key))continue;
      let from=playPoint(slot.approach);
      // If the chairs funnel both dogs to one grid cell, reserve distinct
      // run-ups so simultaneous recalls do not land on the same spot.
      const clash=p=>ds.some(b=>b.visit&&!(b.visit.bed&&b.visit.phase==='sleep')&&dist2(b.visit.from,p)<32**2);
      if(from&&!(day&&ask&&slot.chair)&&clash(from)){
        const dx=from.x-slot.seat.x,dy=from.y-slot.seat.y,k=40/hypot(dx,dy);
        from=playPoint({x:from.x+dx*k,y:from.y+dy*k});
        if(!from||dist2(from,slot.seat)>160**2||
           clash(from))continue;
      }else if(!from||dist2(from,slot.approach)>45**2)continue;
      if(slot.chair){
        const dx=slot.approach.x-slot.seat.x,dy=slot.approach.y-slot.seat.y,len=hypot(dx,dy);
        // Crouch clear of an armchair's seat.
        const least=f.d/2+(f.category==='armchair'?30:12),along=p=>((p.x-slot.seat.x)*dx+(p.y-slot.seat.y)*dy)/len;
        if(day&&ask&&f.category==='armchair')from=playPoint({x:slot.seat.x+dx*(least+8)/len,y:slot.seat.y+dy*(least+8)/len});
        for(let back=8;back<=24&&from&&along(from)<least;back+=8)
          from=playPoint({x:slot.approach.x+dx*back/len,y:slot.approach.y+dy*back/len});
        if(!from)continue;
        const x=from.x-slot.seat.x,y=from.y-slot.seat.y;
        if(along(from)<least||abs(dx*y-dy*x)/len>18)continue;
        if(f.category==='armchair')slot.least=least-4;
      }
      // Reject approaches obstructed after a furniture edit.
      if(nav.active.some(other=>other!==f&&(slot.chair?[.1,.2,.3,.4,.5,.6,.7,.8,.9,1]:[.25,.5,.75,1]).some(t=>
        hits(from.x+(slot.seat.x-from.x)*t,
                    from.y+(slot.seat.y-from.y)*t,other,slot.chair?13:5))))continue;
      if(!ask&&!launchOK(from,slot.seat))continue;
      const heading=atan2(slot.seat.y-from.y,slot.seat.x-from.x);
      if(!setRoute(a,from,'walk',heading,day&&ask?findPath(a.item,from):undefined))continue;
      if(day&&ask)slot.dayFallback=true;
      a.reserved=slot;a.nextAction='sofa';return false;
    }
    if(day&&ask&&room.ownerActivity){
      const o=room.ownerActivity;
      for(const d of [90,120])for(const s of [0,40,-40,80,-80]){
        const p=playPoint({x:o.x+d*sin(o.yaw)+s*cos(o.yaw),y:o.y-d*cos(o.yaw)+s*sin(o.yaw)});
        if(p&&dist2(p,o)>=75**2&&!taken(p)&&!ds.some(b=>b!==a&&dist2(b.item,p)<60**2)&&setRoute(a,p,'walk',atan2(o.y-p.y,o.x-p.x))){
          a.matStay=true;a.nextAction=null;return false;
        }
      }
    }
    return false;
  }
  const duet=pairRoutine(ds,poses,()=>{
    if(!lounge)return false;
    for(let x=660;x<=900;x+=20)for(let y=280;y<=360;y+=20){
      const p=playPoint({x,y});
      if(!p||p.x!==x||p.y!==y||!inPoly(x,y,lounge.points))return false;
    }
    return true;
  });
  const daybed=id=>items.find(f=>f.id===id&&f.category==='daybed'&&f.visible!==false&&f.w>=90&&f.d>=180);
  const family=companions(ds,playMove,playEnd,servingSpot,daybed);
  // Night on the page (`room.tuckIn`): asleep from the first picture, and back to bed after being up.
  let tucked=false;
  function night(){
    if(!room?.tuckIn)return;
    const dark=room.hour>=21||room.hour<6,bed=daybed('客廳-2');
    if(!tucked){tucked=true;if(dark&&!room.busy)family.tuckIn(bed,playPoint,room.ownerActivity);}
    if(!dark){family.home(null,null);return;}
    // Called over and then left alone for about a minute: she goes back to bed by herself.
    for(const a of ds){
      if(!a.play||a.play.life||room.busy||room.awake||a.pathIndex<a.path.length){a.calm=null;continue;}
      if(a.calm?.play!==a.play)a.calm={play:a.play,at:a.clock};
      else if(a.clock-a.calm.at>60)playEnd(a.play);
    }
    if(!room.busy)family.home(room.ownerActivity,bed);
  }
  function advance(dt) {
    // Poses are reused even when a routine returns before the per-dog loop.
    for(const pose of poses)pose.feet=pose.steps=pose.surface=pose.jump=null;
    night();
    const cue=room?.workout?.();
    const exercise=workout&&cue?.active&&[cue.x,cue.y,cue.yaw].every(Number.isFinite);
    social.tick(dt,room,!!(exercise||bout||routine&&routine.phase!=='active'));
    let socialActive=false;
    for(const a of ds)if(a.waitDog){socialActive=true;break;}
    if(exercise){
      if(bout)endBout();
      workout.begin?.(nav,cue);
    }else workout?.stop?.(poses);
    if (!exercise&&(!routine||routine.phase==='active')&&!bout&&ds.length >= 2&&ds.every(a=>a.nextAction!=='pair'&&!a.life&&!a.visit&&!a.reserved&&!a.play&&!a.guidePaused&&!a.guideTarget&&!a.guideRoute)&&min(...ds.map(a=>a.clock)) >= nextBoutAt &&
      ds.every(a=>!a.path.length&&['idle','rest','eat'].includes(a.state))) startBout();
    if (bout) {
      bout.elapsed += dt;
      // The follower tracks the leader's current position and re-plans through
      // the same obstacle-aware A* grid whenever the target moves a cell.
      if (!bout.follower.guidePaused&&!bout.follower.guideTarget) bout.follower.chase={ x:bout.leader.item.x,y:bout.leader.item.y };
      if (bout.elapsed > 45||(!bout.leader.path.length&&hypot(bout.follower.item.x-bout.leader.item.x,bout.follower.item.y-bout.leader.item.y) < 34)) endBout();
    }
    family.step(!exercise&&!room?.busy?room?.ownerActivity:null,dt,!!room&&(room.hour>=21||room.hour<6));
    const blocked=exercise||!room||room.busy||bout||routine?.phase==='meal'||
      ds.some(b=>b.item.visible!==false&&(b.play||b.guidePaused||b.guideTarget||b.guideRoute||b.chase));
    if(room?.needs)for(const a of ds){
      a.needs??=Traits.newNeeds?.(a.item.id);
      const near=room.owner&&dist2(room.owner,a.item)<95**2;
      const state=a.visit?.phase??(a.play?'chase':exercise?poses[a.index]?.activity:a.state);
      Traits.stepNeeds?.(a.item.id,a.needs,dt,state,near);
      if(a.speed>100&&a.clock>(a.pantAt??6)){
        a.pantAt=a.clock+12+a.index*3;
        room.onPant?.(a.item.id);
      }
    }
    // No new laps or a running one at bedtime either: the dogs go to sleep.
    if(duet.step(room,dt,blocked||room&&(room.hour>=21||room.hour<6)||routine&&routine.phase!=='active')){
      nextBoutAt=max(nextBoutAt,ds[0].clock+15);
      return;
    }
    life?.tick?.(room,blocked||socialActive,routine?.phase);
    standHere(!exercise&&!atRest()&&!room?.ownerPath?.length?room?.owner:null,dt);
    const walker=!exercise&&room?.owner;
    if(walker){traceWay(walker,room.ownerPath,dt);if(wayN>1)firstStep();ownerPace(walker,dt);}else{wayN=0;stride=1;lastX=NaN;}
    for (let i=0; i < ds.length; i++) {
      const a = ds[i], pose = poses[i]; a.clock += dt;pose.prep=0;pose.bound=a.reserved&&!a.reserved.chair?a.reserved.seat:a.visit&&!a.visit.chair&&['crouch','jump'].includes(a.visit.phase)?a.visit.seat:a.pathIndex<a.path.length?a.path[a.path.length-1]:null;   // where it is going: the cushion, not the floor before it
      pose.boundRise=pose.bound&&(pose.bound===a.reserved?.seat?a.reserved.height:pose.bound===a.visit?.seat?a.visit.height:0)||0;
      if(routine?.phase==='sleep'||routine?.phase==='nap')freshWay(a);
      if(a.mealWaitAt&&(!room?.owner||dist2(room.owner,a.mealWaitAt)>65**2)){
        a.mealWaitAt=null;a.until=a.clock;a.failedOwnerWaits=0;
      }
      if(a.item.visible===false){pose.activity=null;pose.sofa=null;pose.elevation=0;pose.speed=0;continue;}
      // Reconnect a stale walk before treating it as arrival.
      if(a.state==='walk'&&a.goal&&a.pathIndex>=a.path.length&&!a.dodge&&!a.play&&!a.guideRoute){
        const path=a.goal.entry?bowlPath(a,a.goal):findPath(a.item,a.goal);
        if(path.length){a.path=path;a.pathIndex=0;}
        else{
          if(a.life)life?.release?.(a);
          a.reserved=a.goal=a.nextAction=null;a.path=[];a.pathIndex=0;a.speed=a.speedTarget=0;a.state='stand';a.until=a.clock+2;
        }
      }
      pose.playArrived=false;
      const mate=ds[1-i];
      if(mate&&mate.item.visible!==false){a.mateAt??={x:0,y:0};a.mateAt.x=mate.item.x;a.mateAt.y=mate.item.y;pose.mate=a.mateAt;}else pose.mate=null;
      pose.playMood=a.play?.mood||undefined;
      pose.consider=!!a.play?.consider||!!a.life?.consider&&a.life.wait>a.clock;
      pose.household=!!room?.dogLife;
      pose.quietBlocked=!!(blocked||a.asked||a.visit||a.reserved||routine&&routine.phase!=='active'||room&&(room.hour>=21||room.hour<6));
      const fidget=a.life?.fidget?.kind==='lie'?null:a.life?.fidget;   // a small thing done while waiting by him
      pose.activity=fidget?.kind??a.life?.kind;
      pose.focus=a.notice&&a.clock<a.notice.until?a.notice.at:a.life?.target;
      pose.actionTime=fidget?a.clock-fidget.start:a.life?.start==null?0:a.clock-a.life.start;
      if(a.play?.act){pose.activity=a.play.act;pose.actionTime=a.clock-a.play.since;}
      if(!exercise&&workout?.land?.(pose,dt))continue;
      if(a.asked&&!(a.clock<a.want)&&!a.visit&&!a.reserved&&!a.matStay)a.asked=false;
      if(a.matStay){
        if(a.play||a.guideRoute||a.guideTarget||!['tv','read','pad'].includes(room?.ownerActivity?.id)||room.hour>=21||room.hour<6)a.matStay=false;
        else if(a.pathIndex>=a.path.length||dist2(a.item,a.path.at(-1))<1){
          a.state='down';a.speed=a.speedTarget=0;a.until=a.clock+1;
          Object.assign(pose,{state:'down',x:a.item.x,y:a.item.y,heading:a.item.angle||0,speed:0,sofa:null,elevation:0});
          continue;
        }
      }
      const sofaBlocked=a.asked?exercise||!room||room.busy||bout||ds.some(b=>b.item.visible!==false&&(held(b)||b.guidePaused||b.guideTarget||b.guideRoute)):blocked;
      if(!a.life&&!a.waitDog&&!a.matStay&&sofaStep(a,pose,dt,sofaBlocked))continue;
      if(exercise){a.dodge=null;workout.update?.(a,pose,cue,dt,room.onWorkoutBark);continue;}
      if(yieldStep(a,pose,dt))continue;
      if(a.play?.trick==='spin'&&!a.play.done)trickStep(a,pose);
      else if(Number.isFinite(a.play?.heading)){
        a.item.angle=wrap((a.item.angle||0)+clamp(wrap(a.play.heading-(a.item.angle||0)),-dt*5,dt*5));
      }
      if(a.life?.wait>a.clock){
        Object.assign(pose,{id:a.item.id,x:a.item.x,y:a.item.y,heading:a.item.angle||0,
          speed:0,state:'stand',phase:a.phase,role:null,excitement:excite(a,0)});
        continue;
      }
      if(a.guideRoute){
        const delta=max(0,a.guideProgress-a.guideDistance),step=min(delta,75*dt),target=pointOnGuide(a,a.guideDistance+step);
        if(target&&step>0){const dx=target.x-a.item.x,dy=target.y-a.item.y,d=hypot(dx,dy);if(d>0){const h=atan2(dy,dx);a.item.angle=a.turnFromExit?wrap((a.item.angle||0)+clamp(wrap(h-(a.item.angle||0)),-3*dt,3*dt)):h;if(abs(wrap(h-a.item.angle))<.02)a.turnFromExit=false;a.item.x+=dx*min(1,step/d);a.item.y+=dy*min(1,step/d);}a.guideDistance+=step;a.phase=(a.phase+dt*75*.18)%TAU;}
        a.speed=delta>0?75:0;a.state=delta>0?'walk':'stand';
        pose.id=a.item.id;pose.x=a.item.x;pose.y=a.item.y;pose.heading=a.item.angle||0;pose.speed=a.speed;pose.state=a.state;pose.phase=a.phase;pose.role=null;pose.excitement=excite(a);pose.standImmediate=delta<=0;continue;
      }
      if (a.guidePaused) {
        pose.id=a.item.id; pose.x=a.item.x; pose.y=a.item.y; pose.heading=a.item.angle||0;
        pose.speed=0; pose.state='stand'; pose.phase=a.phase; pose.role=null; pose.excitement=excite(a,0); pose.standImmediate=true;
        continue;
      }
      if (a.chase&&a.state!=='chase') {
        if (a.clock >= (a.chaseRetryAt||0)) {
          if (setRoute(a,a.chase,'chase')) a.state='chase';
          else a.chaseRetryAt=a.clock+2;
        }
      } else if (a.state==='chase'&&a.chase) {
        if (!a.goal||dist2(a.goal,a.chase) > CELL*CELL*4) setRoute(a,a.chase,'chase');
      }
      if (a.pathIndex < a.path.length) {
        // Ease into acceleration and round off the turn without changing
        // waypoints or advancing phase independently of actual travel.
        if(expressive&&a.launchPrep>0){
          pose.prep=sin(PI*min(1,(.12-a.launchPrep+dt)/.12))**2;
          a.launchPrep=max(0,a.launchPrep-dt);a.speed=0;a.acceleration=0;
        }else if(expressive){
          const want=(a.speedTarget-a.speed)*3.2;
          a.acceleration=((a.speed>0?a.acceleration:0)||0)*exp(-dt*13)+want*(1-exp(-dt*13));
          a.speed=clamp(a.speed+a.acceleration*dt,0,max(a.speed,a.speedTarget));
        }else a.speed += (a.speedTarget-a.speed)*min(1,dt*2.8);
        if(a.state==='chase'||a.life?.kind==='shelter')a.ownerSqueezeUntil=null;
        if(room?.ownerPath?.length&&a.state==='walk'&&!a.play&&!a.life)a.speed=min(a.speed,100);
        if(a.ownerSqueezeUntil>a.clock)a.speed=min(a.speed,18);
        // There is no room to turn round between the gate's sides: back straight out first.
        backOut(a);
        // Pivot before a sharp reversal (especially after picking up the ball).
        const next=a.path[a.pathIndex];
        if(next?.back)a.speed=min(a.speed,26);
        // Two dogs side by side have no room to turn, and waited for each other for ever:
        // after two seconds one takes a small step away. Brushing past is the last resort.
        const stuck=a.clock-(a.stillAt??a.clock),clearance=stuck>(a.play?9:12)?0:24;
        // Only a dog that really stood still for the other one; the time it lay resting does not count.
        const held=a.stride===0&&a.clock-(a.wayAt??-9)<3;
        const shuffle=(a.play?a.play.trip:!a.chase)&&stuck>2&&held&&!(a.play&&stuck>8)&&sidestep(a,dt);
        if(a.play&&!next?.back&&hypot(next.x-a.item.x,next.y-a.item.y)>1){
          const angle=wrap(atan2(next.y-a.item.y,next.x-a.item.x)-(a.item.angle||0));
          if(abs(angle)>.82){
            const h=a.item.angle||0,turn=clamp(angle,-dt*6,dt*6);
            const safe=t=>!a.play.trip||ds.every(b=>{
              if(b===a||b.visit)return true;
              const q=poses[b.index],j=q.heading??b.item.angle??0;
              const before=bodyGap(a.item,h,q,j),after=bodyGap(a.item,h+t,q,j);
              return after>=clearance||after>=before;
            });
            if(safe(turn)){a.item.angle=wrap(h+turn);a.speed=0;}
            // If turning would sweep the other dog, step away first.
          }
        }
        if(a.play&&a.pathIndex===a.path.length-1){
          const distance=hypot(next.x-a.item.x,next.y-a.item.y);
          a.speed=min(a.speed,max(23,distance*4));
        }
        // A step aside has ended: it walks on, and waits again before the next one.
        if(a.shuffled&&!shuffle)a.stillAt=a.clock;a.shuffled=shuffle;
        const stride=shuffle?0:giveWay(a,dt);
        a.stride=stride;if(!stride)a.speed=0;
        if(stride&&ownerStops(a,next,dt)){
          if(!a.path.length)continue;
        }else a.ownerStopSince=null;
        // Not yet facing the way it goes: short slow steps and a quicker turn, never a sideways slide.
        const off=next.back?0:abs(wrap(atan2(next.y-a.item.y,next.x-a.item.x)-(a.item.angle||0)));
        // Out of the other dog's way comes first.
        const close=ds.some(b=>b!==a&&b.item.visible!==false&&dist2(a.item,b.item)<(a.play||a.chase?28:80)**2);
        const old=a.turnEase??1,ease=close||a.play?.trip?1:hypot(next.x-a.item.x,next.y-a.item.y)<2?old:clamp(1-(off-.42)/.7,.15,1);
        a.turnEase=old+(ease-old)*(1-exp(-dt*(ease<old?25:20)));
        const rate=a.play?.trip?3:min(a.life?4.3:9,(a.state==='chase'?4:3)+(a.play?3.5:2.5)*(1-a.turnEase));
        let remaining=a.speed*stride*a.turnEase*dt *
          (room?.owner&&a.state==='chase'&&!a.play&&off>.3?.7:1);
        // Crossing two cells during one tick still gets one steering budget.
        let steering=a.life?rate*dt:Infinity;
        while (remaining > 0&&a.pathIndex < a.path.length) {
          const p=a.path[a.pathIndex],d=hypot(p.x-a.item.x,p.y-a.item.y);
          const step=min(d,remaining);
          // Round his legs while he carries the water (dog_water.js).
          const met=d>0&&room?.waterStops?.(a,p,step,rate,dt,paws);
          if(met==='wait')a.speed=a.stride=0;
          if(met)break;
          if(a.play?.trip&&d>0){
            const next={x:a.item.x+(p.x-a.item.x)*step/d,y:a.item.y+(p.y-a.item.y)*step/d};
            const hit=ds.find(b=>{
              if(b===a||b.item.visible===false)return false;
              const q=poses[b.index],h=a.item.angle||0,j=q.heading??b.item.angle??0;
              if(q.sofa&&q.elevation>15)return false;
              const turn=wrap(atan2(p.y-a.item.y,p.x-a.item.x)-h);
              const heading=h+clamp(turn*(expressive?1-exp(-dt*14):1),-rate*dt,rate*dt);
              const before=bodyGap(a.item,h,q,j),after=bodyGap(next,heading,q,j);
              return after<clearance&&after<before-.001;
            });
            if(hit){
              a.speed=0;a.stride=0;a.tripBlocked=(a.tripBlocked||0)+dt;
              if(a.tripBlocked>1&&a.clock>(a.detourAt||0)){
                a.detourAt=a.clock+1.5;detour(a,hit);
              }
              break;
            }
            a.tripBlocked=0;
          }
          if (d > 0) {
            const heading=atan2(p.y-a.item.y,p.x-a.item.x);
            const turn=wrap(heading-(a.item.angle||0));
            const limit=min(steering,rate*dt);
            const delta=clamp(expressive?turn*(1-exp(-dt*14)):turn,-limit,limit);
            steering-=abs(delta);
            if(!p?.back)a.item.angle=wrap((a.item.angle||0)+delta);
            const nx=a.item.x+(p.x-a.item.x)*step/d,ny=a.item.y+(p.y-a.item.y)*step/d;
            if(a.goal&&!a.play&&!a.guideRoute&&a.life?.kind!=='follow'&&!(a.makingRoom>a.clock)&&!stepOK(a.item,{x:nx,y:ny})){
              a.speed=0;a.stride=0;
              if(a.life)life?.release?.(a);
              a.reserved=a.goal=a.nextAction=null;a.path=[];a.state='idle';a.until=a.clock+2;a.chaseRetryAt=a.clock+3;
              break;
            }
            a.item.x=nx;a.item.y=ny;
          }
          remaining -= step;
          if (d <= step+0.01) a.pathIndex++;
        }
        a.phase=(a.phase+dt*a.speed*stride*a.turnEase*0.18) % TAU;
        if (a.path.length&&a.pathIndex >= a.path.length) {
          if (a.goal?.face != null) a.item.angle=a.goal.face;
          if(a.play){a.path=[];a.pathIndex=0;a.goal=null;a.speed=a.speedTarget=0;a.state='stand';a.until=Infinity;}
          else if (a.state==='chase'&&a.chase) { a.path=[]; a.goal=null; a.state='idle'; a.speed=0; a.speedTarget=0; }
          else if (a.nextAction === 'bout-lead') { a.path = []; a.goal = null; a.speed = 0; a.speedTarget = 0; a.state = 'idle'; }
          else finishGoal(a);
        }
      } else if (!a.waitDog && !(bout && (a === bout.leader || a === bout.follower)) && !a.life && a.clock >= a.until) {
        if(a.state==='eat'&&life?.afterMeal?.(a,room));
        else if (['rest','sit','down','stretch','eat','idle','stand','sniff'].includes(a.state)) startCycle(a);
      }
      pose.id=a.item.id; pose.x=a.item.x; pose.y=a.item.y; pose.heading=a.item.angle || 0;
      if(a.waitDog?.phase==='sit'){
        pose.focus=a.waitDog.focus;pose.activity='tvSide';
        if(a.waitDog.tv===true)pose.actionTime=a.clock-a.waitDog.start;   // she sits up at the click of the remote (life_watch)
        const t=a.clock-a.waitDog.start-a.waitDog.scratchAt;
        if(a.waitDog.tv==='linger'&&t>=0&&t<2){pose.activity='scratch';pose.actionTime=t;}
      }
      pose.playArrived=!!a.play && a.pathIndex>=a.path.length;
      pose.turnedBackAt=a.turnedBackAt;
      pose.speed = a.pathIndex < a.path.length ? a.speed*(a.stride??1)*(a.turnEase??1) : 0; if(a.path[a.pathIndex]?.back)pose.speed=min(pose.speed,6); pose.state = a.pathIndex<a.path.length&&(a.stride===0||a.blocked>.2&&!a.speed)?'stand':a.state; pose.phase = a.phase; pose.role = a.role || null; pose.excitement = excite(a, pose.speed); pose.standImmediate = false;
      family.pose(a,pose,dt);
      // The gate's bowls hang 15 cm up: the head stays at bowl height and nods into it, the feet stand.
      if(pose.state==='eat'&&!a.play?.watchFetch&&atGate(a.item))pose.mealBite={pitch:-.4+.07*sin(a.clock*5+a.index*2),drop:2+sin(a.clock*10+a.index*2)*.8};
      if(a.play?.greet){pose.excitement=1;pose.focus=a.play.focus;}
      // Waiting on the way is not the activity it is walking to.
      if(a.stride===0&&a.pathIndex<a.path.length){pose.speed=0;pose.activity=undefined;pose.focus=null;}
      if(pose.activity==='tvSide')watchTV(room,pose);
      if(pose.activity==='desk')deskResponse(room,pose);
    }
    const first = ds.find(a => a.item.id === '狗-1');
    const voiceDog=first && {...poses[first.index],visible:first.item.visible,
      mealWaiting:!!first.play?.meal && first.pathIndex >= first.path.length,
      interrupted:!!(first.asked || first.play && !first.play.life || first.guidePaused || first.guideTarget || first.guideRoute || exercise || room?.busy)};
    const quietHours=room&&(room.hour>=21||room.hour<6);
    mealVoice(dt,!quietHours&&!exercise && !room?.busy ? room?.ownerActivity:null,voiceDog);
    if(!exercise)makeRoom(dt);
      return poses;
  }
  function update(dtSeconds) {
    let remaining=clamp(Number(dtSeconds) || 0,0,0.5);
    while (remaining > 0) {
      const step=min(0.1,remaining);
      advance(step);
      remaining -= step;
    }
    return poses;
  }
  return { petSpot,setSocialScene:social.call,finishSocialScene:social.finishCall,getDogItems:()=>ds.map(a=>a.item),get ownerStride(){return stride;},get ownerBlock(){return stuck;},get needs(){return ds.map(a=>({...a.needs}));},get toyGrid(){return {walls:nav.walls,active:nav.active,openings:nav.openings};},setLivingRoom(value){room=value;},
    get respondingToOwner(){return !!(room?.life&&room.needs&&Traits.activity?.(room));},
    get pairing(){return ds.some(a=>a.nextAction==='pair');}, memory: id=>memory.get(id), clearMemory:()=>memory.clear(),
    rememberInteraction(id,action){const key=action==='touch'?'pet':action;const toy=key==='fetch'?'球球':key==='search'?'藏起的玩具':null;return memory.record(id,key,{toy});},
    get onSofa(){return ds.some(a=>a.visit||a.reserved);},
    // A meal under way (on the way to the bowl or eating): nothing that starts by itself takes a dog from it.
    get dining(){return ds.some(a=>a.play?.meal||!a.play&&a.meal&&(a.state==='eat'||a.nextAction==='eat'&&a.pathIndex<a.path.length));},
    wakeForGather,isSofaRequested:id=>ds.some(a=>a.item.id===id&&(a.asked||a.want>a.clock||a.reserved||a.visit)),get guiding(){return ds.some(a=>a.play?.trip||a.guidePaused||a.guideTarget||a.guideRoute);},tripGoal,tripPlan,requestSofa,playConsider,playCarry,playGround,ownsMove:token=>!!token&&ds.some(a=>a.play===token),exploreLounge,setRoutine,bowlFor,petClear,lookUp,playPoint,playMove,playHold,playGo,playEnter,playPose,playTrick,playGreet,playRelease,playEnd,isPlaying:id=>ds.some(a=>a.item.id===id&&a.play),isHeld:id=>ds.some(a=>a.item.id===id&&held(a)),update,rebuild,poses,setChaseTarget,clearChaseTarget,setGuideTarget,clearGuideTarget,setGuideRoute,setGuideProgress,findDogPath,findRoomGoal,clearFloor:freeAt,pauseDog,resumeDog,get gridBuilds() { return gridBuilds; },
    walkGrid:()=>({minX:nav.minX,minY:nav.minY,cols:nav.cols,rows:nav.rows,cells:[...nav.cells]}) };
}
