// Cheap obstacle avoidance for the outdoor walk. All units are world metres.
// A hashed grid indexes static props; the owner slides sideways around them
// and each dog keeps its side by moving ahead or behind the owner instead.
export const OWNER_R=.3,DOG_R=.25,MARGIN=.08,OWNER_LIMIT=1.5,DOG_GAP=.6,DOG_OWNER_GAP=.5,DOG_HARD=DOG_R;
const TRAIL=1.4;
// Per-frame limits, as multiples of the distance walked: the sidestep moves at most LATERAL_RATE sideways per metre,
// and leaving a prop's footprint at most PUSH_RATE per metre, so the owner never jumps (allow a quarter stride of catch-up).
export const LATERAL_RATE=1.0,PUSH_RATE=2.0,MAX_STEP=1.25;
const CLEAR_STEP=Math.hypot(1,PUSH_RATE); // forward stride plus sideways correction
// Props a leash must not run through: trunks, poles, posts and signposts (not low furniture, lane edges or grass).
const POLE=/tree|lamp|sign|post|pier|pillar|mirror|willow|acacia|bamboo|pole|hydrant|telephone|bus_stop|shelter|charging|locker/;
const poleKinds=new Map();
export const isLeashBlocker=o=>{
  if(o.r>.6)return false;
  let v=poleKinds.get(o.kind);
  if(v===undefined)poleKinds.set(o.kind,v=POLE.test(o.kind??''));
  return v;
};

// Long barriers, and how far ahead (m) a dog's side of the owner is checked against them.
// (gate_pier: a dog on the far side of a pier from him walked through it to come back)
const BARRIER=/hedge|rail|wall|gate_pier/,AHEAD=[0,2,3.2];
// World position of the home's front gate (building_core CORE_WAYPOINTS.frontGate through the world transform; a test checks it).
export const HOME_GATE_WORLD=[-5.5,-4.65];
// The gate-to-route link as segments: from the gate to the first point of route 0 (the player's walk leaves the gate this way).
export const GATE_LINK=d=>{const p=d.routes?.[0]?.p?.[0];return p?[[HOME_GATE_WORLD,[p[0],p[1]]]]:[];};

// Read-only extra footprints from the landmark, park, lane and vegetation layers (world metres), merged
// with the street/tree/park lists by the journey player. `context` is the world context (data, sidewalkPath).
export async function extraObstacles(data,context={data}){
  const [land,lane,veg,park]=await Promise.all([import('./layers/landmarks.js'),import('./layers/lanes.js'),
    import('./layers/vegetation.js'),import('./layers/park.js')]);
  const d=context.data??data,features=park.parkFeatures(d);
  return {
    park:park.parkExtraObstacles(d,features),
    landmarks:land.landmarkObstacles(d),
    // The lane props are indexed only near journey routes. The walk from the home's front gate to the route start is not a route,
    // so its street edge (railings, hedges) was missing from the avoidance (the owner and a dog crossed the kerb railing there).
    lanes:lane.laneObstacles(lane.laneNetwork(d),[...lane.routeSegments({...context,data:d}),...GATE_LINK(d)]),
    vegetation:veg.vegetationObstacles(d)
  };
}
// The walk's two heavy plans: every static prop it avoids, and the repaired routes behind the pavement path (both in
// world metres). Pure data in, pure data out: the walk runs this in journey_obstacle_worker.js, because generating the
// park and landmark plans and repairing the routes stalled the start for over half a second.
export async function planWalkData({source,data,anchor,segments}){
  const [{streetObstacles},{treeObstacles},{parkObstacles},{prepareJourneyRoutes}]=await Promise.all([
    import('./layers/streetscape.js'),import('./layers/trees.js'),import('./layers/park.js'),import('./journey_route.js')]);
  const routes=prepareJourneyRoutes(data);
  const props=[...streetObstacles(source,anchor),...treeObstacles(source),...parkObstacles(source),
    ...Object.values(await extraObstacles(source,{data,laneRouteSegments:segments})).flat()];
  return {props,routes};
}
// planWalkData off the main thread; without a module worker (or if it fails) it runs here as before.
export async function planWalk(input,{Worker=globalThis.Worker,timeout=20000,fallback=true}={}){
  let worker,timer;
  try{
    if(Worker)return await new Promise((resolve,reject)=>{
      worker=new Worker(new URL('./journey_obstacle_worker.js',import.meta.url),{type:'module'});
      timer=setTimeout(()=>reject(Error('Obstacle plan timeout')),timeout);
      worker.onmessage=e=>e.data?resolve(e.data):reject(Error('Obstacle plan failed'));
      worker.onerror=worker.onmessageerror=reject;
      worker.postMessage(input);
    });
  }catch(error){if(!fallback)throw error;/* The same plan is built below. */}
  finally{clearTimeout(timer);worker?.terminate();}
  if(!fallback)throw Error('No worker for the walk plan');
  return planWalkData(input);
}
// The plan was the longest wait at departure (0.66 s in its worker on a Mac) and does not depend on the walk chosen,
// so it is made once: ahead of time when possible, else at departure. A failed ahead-of-time try never runs the plan
// on the main thread; departure then tries again, with the fallback.
export function createWalkPlanner(plan=planWalk){
  let pending=null;
  const make=(source,context,fallback)=>pending??=plan({source,data:context.data,anchor:context.transform.anchor,
    segments:context.laneRouteSegments},{fallback}).catch(error=>{pending=null;throw error;});
  return {
    ahead:(source,context)=>make(source,context,false),
    now:(source,context)=>make(source,context,true).catch(()=>make(source,context,true))
  };
}
// Run `run` once, in idle time, after the outdoor world has its route segments (building them here would stall a frame).
export function whenIdleAndReady(ready,run,{wait=3000,tries=40,later=setTimeout,idle=globalThis.requestIdleCallback}={}){
  const check=()=>{
    if(ready())idle?idle(run,{timeout:5000}):later(run,0);
    else if(--tries>0)later(check,wait);
  };
  later(check,wait);
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function createObstacleIndex(list,cell=4){
  const grid=new Map(),items=[];
  const key=(i,j)=>i*73856093^j*19349663;
  for(const o of list){
    if(!Number.isFinite(o.x)||!Number.isFinite(o.z)||!(o.r>0))continue;
    items.push(o);
    const k=key(Math.floor(o.x/cell),Math.floor(o.z/cell));
    let a=grid.get(k);if(!a)grid.set(k,a=[]);a.push(o);
  }
  // Calls the visitor for each prop whose cell touches the search square.
  function each(x,z,reach,visit){
    const i0=Math.floor((x-reach)/cell),i1=Math.floor((x+reach)/cell);
    const j0=Math.floor((z-reach)/cell),j1=Math.floor((z+reach)/cell);
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const a=grid.get(key(i,j));
      if(a)for(const o of a)visit(o);
    }
  }
  return {items,each,get size(){return items.length;}};
}

// Keep only props within `range` metres of a polyline of [x,z] points.
export function obstaclesNearPath(list,path,range=8){
  const cell=range,seen=new Set();
  // Long straight stretches can skip whole grid cells between route vertices.
  let previous=null;
  for(const point of path){
    const [x,z]=point;
    if(previous){
      const dx=previous[0]-x,dz=previous[1]-z,n=Math.ceil(Math.hypot(dx,dz)/cell);
      for(let i=1;i<n;i++)seen.add(Math.floor((x+dx*i/n)/cell)+','+Math.floor((z+dz*i/n)/cell));
    }
    seen.add(Math.floor(x/cell)+','+Math.floor(z/cell));
    previous=point;
  }
  const near=new Set();
  for(const k of seen){const [i,j]=k.split(',').map(Number);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)near.add((i+a)+','+(j+b));}
  return list.filter(o=>near.has(Math.floor(o.x/cell)+','+Math.floor(o.z/cell)));
}

// Sideways offset (metres, along the left normal) that clears nearby props.
// `previous` is the offset used a moment ago; staying close to it keeps the
// choice of side stable. Each prop widens into a gentle ramp along the path,
// so the owner eases out and back instead of stepping.
const LATERALS=Array.from({length:121},(_,i)=>(i-60)*.025);
export function ownerOffset(index,x,z,fx,fz,previous=0,ramp=1.5){
  const nx=-fz,nz=fx,near=[];
  index.each(x,z,2.6+ramp+TRAIL,o=>{
    const dx=o.x-x,dz=o.z-z,a=dx*fx+dz*fz,p=dx*nx+dz*nz;
    const B=o.r+OWNER_R+MARGIN,A=B+ramp;
    // Hold the full sidestep until the trailing dogs have passed the prop too.
    const e=a<-TRAIL?a+TRAIL:Math.max(a,0);
    if(Math.abs(e)>=A||Math.abs(p)>=B+OWNER_LIMIT)return;
    near.push([p,B*(1-(e/A)*(e/A)),Math.abs(p-previous)<.05?0:p>previous?1:-1]);
  });
  if(!near.length)return 0;
  let best=0,bestCost=Infinity;
  for(const L of LATERALS){
    let cost=.05*L*L+.04*(L-previous)*(L-previous);
    // Never tunnel through a prop: moving to its far side from where the owner is now is heavily penalised,
    // so the owner eases to the free side and holds it instead of crossing a hedge or rail.
    for(const [p,need,side] of near){
      const pen=need-Math.abs(p-L);if(pen>0)cost+=400*pen*pen;
      if(side&&side*(p-L)<0)cost+=60;
    }
    if(cost<bestCost){bestCost=cost;best=L;}
  }
  return best;
}

function segmentDistance(px,pz,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,t=clamp(((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1),0,1);
  return Math.hypot(px-ax-dx*t,pz-az-dz*t);
}

// Candidate spots tried cheapest first: [forward/back shift (m), lateral scale].
// A small scale tucks the dog in behind or ahead of the owner for that stretch.
const cost=([shift,scale])=>Math.abs(shift)*.6+(scale<1?(1-scale)*1.2:(scale-1)*1.4);
const CANDIDATES=[0,-.5,.5,-1,1,-1.5,1.5].flatMap(shift=>[1,.6,.3,0,1.4,1.8].map(scale=>[shift,scale]))
  .sort((a,b)=>cost(a)-cost(b));

export function createJourneyAvoid(list,{cell=4}={}){
  const index=createObstacleIndex(list,cell);
  // Per-frame working set: the props within 8 m of the owner, gathered once and refreshed every metre of walking,
  // so the many small lookups below scan a short array instead of re-hashing grid cells.
  let cur=index,vx=NaN,vz=NaN;
  const view={items:[],each(x,z,reach,visit){
    for(const o of this.items)if(Math.abs(o.x-x)<=reach&&Math.abs(o.z-z)<=reach)visit(o);
  }};
  function refresh(x,z){
    if(Math.hypot(x-vx,z-vz)<1)return;
    vx=x;vz=z;view.items=[];index.each(x,z,8,o=>{if(Math.abs(o.x-x)<=8&&Math.abs(o.z-z)<=8)view.items.push(o);});
  }
  const dogs=[{shift:0,scale:1,pick:null,off:[0,0],hold:0},{shift:0,scale:1,pick:null,off:[0,0],hold:0}];
  let last=null,lateralState=0,sepState=0,pushState=[0,0],headState=null,lastOwner=null;
  function blocked(cur,qx,qz,ox,oz,other,near=true){
    let bad=false;
    cur.each(qx,qz,3,o=>{
      if(bad)return;
      if(Math.hypot(o.x-qx,o.z-qz)<o.r+DOG_R+MARGIN)bad=true;
      else if(segmentDistance(o.x,o.z,ox,oz,qx,qz)<o.r+.06&&Math.hypot(o.x-ox,o.z-oz)>o.r+.1)bad=true;
    });
    if(bad)return true;
    if(near&&Math.hypot(qx-ox,qz-oz)<DOG_OWNER_GAP+.05)return true;
    if(other&&Math.hypot(other[0]-qx,other[1]-qz)<DOG_GAP+.1)return true;
    return false;
  }
  // Is a hedge, rail or wall between these two points? A dog let out past the end of one is left on its far side.
  function fenced(ax,az,bx,bz){
    let hit=false;
    cur.each(bx,bz,3,o=>{if(!hit&&BARRIER.test(o.kind)&&segmentDistance(o.x,o.z,ax,az,bx,bz)<o.r+.1)hit=true;});
    return hit;
  }
  function pushOut(p,radius,props=cur){
    for(let k=0;k<3;k++){
      let moved=false;
      props.each(p[0],p[1],radius+2,o=>{
        const dx=p[0]-o.x,dz=p[1]-o.z,d=Math.hypot(dx,dz),min=o.r+radius;
        if(d<min){
          const u=d>1e-6?[dx/d,dz/d]:[1,0];
          p[0]=o.x+u[0]*min;p[1]=o.z+u[1]*min;moved=true;
        }
      });
      if(!moved)return;
    }
    // Alternating projections can bounce between two overlapping trunks.
    // Search only after all three passes failed at the actual dog position.
    if(props!==index)return;
    let clear=true;
    const check=o=>{if(Math.hypot(p[0]-o.x,p[1]-o.z)<o.r+radius-1e-6)clear=false;};
    const x=p[0],z=p[1];
    index.each(x,z,radius+2,check);
    if(clear)return;
    for(let ring=1;ring<=16;ring++)for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      p[0]=x+.06*ring*Math.cos(a);p[1]=z+.06*ring*Math.sin(a);
      clear=true;index.each(p[0],p[1],radius+2,check);
      if(clear)return;
    }
    p[0]=x;p[1]=z;

  }
  function separate(a,b,gap){
    const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
    if(d>=gap)return;
    const u=d>1e-6?[dx/d,dz/d]:[0,1],push=(gap-d)/2;
    a[0]-=u[0]*push;a[1]-=u[1]*push;b[0]+=u[0]*push;b[1]+=u[1]*push;
  }
  // Leash side: if the leash from the owner to a dog would run through a pole, trunk or signpost, the dog
  // moves to the owner's side of it. The move is a blend (fast in, slow out), never a snap.
  function leashHit(o,q){
    let hit=null;
    const mx=(o[0]+q[0])/2,mz=(o[1]+q[1])/2,reach=Math.hypot(q[0]-o[0],q[1]-o[1])/2+1.8;
    cur.each(mx,mz,reach,ob=>{
      if(!isLeashBlocker(ob))return;
      const d=segmentDistance(ob.x,ob.z,o[0],o[1],q[0],q[1]);
      if(d<ob.r+.03&&Math.hypot(ob.x-o[0],ob.z-o[1])>ob.r+.1&&(!hit||d<hit.d))hit={ob,d};
    });
    return hit;
  }
  function leashFix(o,q,st,dt,jump){
    if(jump)st.off=[0,0];
    const raw=[q[0],q[1]],cur=[raw[0]+st.off[0],raw[1]+st.off[1]],hit=leashHit(o,cur);
    let want=[0,0];
    if(hit){
      const {ob}=hit,wx=o[0]-ob.x,wz=o[1]-ob.z,wl=Math.hypot(wx,wz)||1,ux=wx/wl,uz=wz/wl,tx=-uz,tz=ux;
      const rx=raw[0]-ob.x,rz=raw[1]-ob.z,al=rx*ux+rz*uz,be=rx*tx+rz*tz,R=ob.r+DOG_R+.06;
      // Nearest spot on the owner's side of the pole, clear of its trunk.
      const a2=Math.max(Math.abs(al),.15),b2=(be<0?-1:1)*Math.max(Math.abs(be),R);
      want=[ob.x+ux*a2+tx*b2-raw[0],ob.z+uz*a2+tz*b2-raw[1]];
    }else if(Math.hypot(st.off[0],st.off[1])>1e-4){
      // Release only once the dog's own spot no longer needs it: keep the offset while its raw spot is still hit.
      if(leashHit(o,raw))want=st.off;
    }
    // Move the applied offset toward the wanted one at a trot (fast in, slower out), never a jump.
    const dx=want[0]-st.off[0],dz=want[1]-st.off[1],d=Math.hypot(dx,dz),step=Math.max(0,dt)*(hit?6:2.5);
    if(d>step){st.off=[st.off[0]+dx/d*step,st.off[1]+dz/d*step];}else st.off=[want[0],want[1]];
    q[0]=raw[0]+st.off[0];q[1]=raw[1]+st.off[1];
  }
  // owner/dogs are [x,z]; dir is the path direction; dt is simulated seconds.
  function step({dt=1/60,owner,dir,dogs:bases,ground}){
    const jump=last&&Math.hypot(owner[0]-last[0],owner[1]-last[1])>3;
    refresh(owner[0],owner[1]);cur=view;
    const last2=last;last=owner;
    const walked=last2?Math.hypot(owner[0]-last2[0],owner[1]-last2[1]):0;
    const len=Math.hypot(dir[0],dir[1])||1;
    // The heading that places the sidestep turns at a limited rate while the owner is offset, so a sharp corner
    // of the path swings the offset spot gently instead of throwing it sideways.
    const heading=Math.atan2(dir[1]/len,dir[0]/len);
    if(jump||headState===null)headState=heading;
    else{
      const diff=Math.atan2(Math.sin(heading-headState),Math.cos(heading-headState));
      const cap=Math.max(.02,1.2*walked/Math.max(Math.abs(lateralState),.3));
      headState+=clamp(diff,-cap,cap);
    }
    const fx=Math.cos(headState),fz=Math.sin(headState),nx=-fz,nz=fx;
    if(jump)lateralState=0;
    const target=ownerOffset(cur,owner[0],owner[1],fx,fz,lateralState);
    // Move at most LATERAL_RATE metres sideways per metre walked: eased, never a jump.
    lateralState+=clamp(target-lateralState,-LATERAL_RATE*walked-.002,LATERAL_RATE*walked+.002);
    const lateral=lateralState;
    const o=[owner[0]+nx*lateral,owner[1]+nz*lateral];
    // Leaving a prop's footprint is eased: the correction may change by at most PUSH_RATE x the distance walked per frame
    // (plus 2 mm), so the owner never snaps; it is only inside a prop for the short eased transition.
    const pushed=[o[0],o[1]];pushOut(pushed,OWNER_R+.01);
    const want=[pushed[0]-o[0],pushed[1]-o[1]];
    if(jump)pushState=want;
    else{
      const cx=want[0]-pushState[0],cz=want[1]-pushState[1],cd=Math.hypot(cx,cz),cap=PUSH_RATE*walked+.002;
      pushState=cd>cap?[pushState[0]+cx/cd*cap,pushState[1]+cz/cd*cap]:want;
    }
    o[0]+=pushState[0];o[1]+=pushState[1];
    // Ease catch-up on open ground. A turn near a barrier can put the capped
    // point inside its footprint even when the corrected target clears it.
    if(jump||!lastOwner)lastOwner=[o[0],o[1]];
    else{
      const sx=o[0]-lastOwner[0],sz=o[1]-lastOwner[1],sd=Math.hypot(sx,sz),max=MAX_STEP*walked+.002;
      if(sd>max){
        const x=lastOwner[0]+sx/sd*max,z=lastOwner[1]+sz/sd*max;
        // A turn may cut the corner of a hedge. Allow the normal push-out
        // speed while crossing a solid footprint, never on an open turn.
        let step=max;
        for(const p of view.items){
          const dx=x-p.x,dz=z-p.z,r=p.r+OWNER_R;
          if(dx*dx+dz*dz<r*r&&BARRIER.test(p.kind)){
            step=Math.min(sd,CLEAR_STEP*walked+.002);
            break;
          }
        }
        o[0]=lastOwner[0]+sx/sd*step;o[1]=lastOwner[1]+sz/sd*step;
      }
      lastOwner=[o[0],o[1]];
    }
    const rate=1-Math.exp(-Math.max(0,dt)*12),out=[];
    // Reject steep banks after obstacle avoidance has shifted the formation.
    const floor=ground?.(...o);
    // The lead starts at a wrist, not at the centre of the torso. Beside
    // a lamp, tuck in before extending the leash behind its projected base.
    const lamps=view.items.filter(p=>p.kind?.includes('lamp')&&Math.hypot(p.x-o[0],p.z-o[1])<3);
    const clearLead=q=>lamps.every(p=>{
      const across=(p.x-o[0])*nx+(p.z-o[1])*nz;
      const along=(p.x-o[0])*fx+(p.z-o[1])*fz;
      const side=(q[0]-o[0])*nx+(q[1]-o[1])*nz;
      const run=(q[0]-o[0])*fx+(q[1]-o[1])*fz;
      if(across*side<=0||along<Math.min(0,run)-.45||along>Math.max(0,run)+.45)return true;
      return Math.abs(side)+p.r+.12<Math.abs(across);
    });
    const safeGrade=q=>!Number.isFinite(floor)||Math.abs(ground(...q)-floor)<=.36+.12*Math.hypot(q[0]-o[0],q[1]-o[1]);
    let taken=null;
    bases.forEach((base,i)=>{
      const b=[base[0]+nx*lateral,base[1]+nz*lateral];
      const f0=(b[0]-o[0])*fx+(b[1]-o[1])*fz,l0=(b[0]-o[0])*nx+(b[1]-o[1])*nz;
      const at=(shift,scale)=>[o[0]+fx*(f0+shift)+nx*l0*scale,o[1]+fz*(f0+shift)+nz*l0*scale];
      const st=dogs[i];
      const free=c=>{
        const q=at(c[0],c[1]);
        // Look ahead so the dog starts moving before the prop reaches it.
        for(const k of AHEAD)if(fenced(o[0]+fx*k,o[1]+fz*k,q[0]+fx*k,q[1]+fz*k))return false;
        return clearLead(q)&&safeGrade(q)&&!blocked(cur,q[0],q[1],o[0],o[1],taken)&&!blocked(cur,q[0]+fx*.55,q[1]+fz*.55,o[0],o[1],null,false)&&
          !blocked(cur,q[0]+fx*1.1,q[1]+fz*1.1,o[0],o[1],null,false);
      };
      // Stay on the current choice while it is free, so dogs do not dither.
      let pick=free(CANDIDATES[0])?CANDIDATES[0]:st.pick&&free(st.pick)?st.pick:null;
      // When nothing was free a moment ago, keep that fallback for 3 frames instead of rescanning every spot.
      if(!pick&&st.hold>0&&st.pick&&!jump&&safeGrade(at(...st.pick))){st.hold--;pick=st.pick;}
      if(!pick)for(const c of CANDIDATES)if(free(c)){pick=c;break;}
      if(!pick){
        st.hold=3;
        // Nothing is free: take the candidate with the most clearance.
        let best=-Infinity;
        for(const c of CANDIDATES){
          const q=at(c[0],c[1]);let m=Infinity;
          if(!safeGrade(q))continue;
          cur.each(q[0],q[1],3,ob=>{m=Math.min(m,Math.hypot(ob.x-q[0],ob.z-q[1])-ob.r);});
          if(m>best){best=m;pick=c;}
        }
      }
      pick??=CANDIDATES[0];
      st.pick=pick;
      if(jump){st.shift=pick[0];st.scale=pick[1];}
      else{
        // Eased, with a top speed so a dog never snaps to its new spot.
        const cap=Math.max(0,dt);
        st.shift+=clamp((pick[0]-st.shift)*rate,-4*cap,4*cap);
        st.scale+=clamp((pick[1]-st.scale)*rate,-2.5*cap,2.5*cap);
      }
      taken=at(pick[0],pick[1]);
      out.push(at(st.shift,st.scale));
    });
    out.forEach((q,i)=>leashFix(o,q,dogs[i],dt,jump));
    for(const q of out)pushOut(q,DOG_R+MARGIN/2);
    if(out.length===2){
      // Hairpins: the dogs are eased apart before they get closer than DOG_GAP and eased back together after.
      const dx=out[1][0]-out[0][0],dz=out[1][1]-out[0][1],d=Math.hypot(dx,dz),need=Math.max(0,DOG_GAP-d);
      if(jump)sepState=0;
      sepState=need>sepState?need:sepState+(need-sepState)*(1-Math.exp(-Math.max(0,dt)*6));
      if(sepState>1e-4){
        const u=d>1e-6?[dx/d,dz/d]:[nx,nz];
        for(const [q,k] of [[out[0],-1],[out[1],1]]){q[0]+=u[0]*k*sepState/2;q[1]+=u[1]*k*sepState/2;}
      }
    }
    // Hard constraints last: spacing between the dogs and from the owner wins over the soft prop margin.
    for(let k=0;k<6;k++){
      if(out.length===2)separate(out[0],out[1],DOG_GAP);
      for(const q of out){
        const dx=q[0]-o[0],dz=q[1]-o[1],d=Math.hypot(dx,dz);
        if(d<DOG_OWNER_GAP){const u=d>1e-6?[dx/d,dz/d]:[nx,nz];q[0]=o[0]+u[0]*DOG_OWNER_GAP;q[1]=o[1]+u[1]*DOG_OWNER_GAP;}
        pushOut(q,k<3?DOG_R+MARGIN/2:DOG_HARD);
      }
    }
    // Spacing has the last word (a dog at worst brushes a thin prop rather than crowd the owner).
    if(out.length===2)separate(out[0],out[1],DOG_GAP);
    for(const q of out){
      const dx=q[0]-o[0],dz=q[1]-o[1],d=Math.hypot(dx,dz);
      if(d<DOG_OWNER_GAP){const u=d>1e-6?[dx/d,dz/d]:[nx,nz];q[0]=o[0]+u[0]*DOG_OWNER_GAP;q[1]=o[1]+u[1]*DOG_OWNER_GAP;}
    }
    return {owner:o,dogs:out,lateral};
  }
  // Push a dog's [x,z] out of the props, in place. The player runs it on where the dog really is: trotting after a spot
  // that has moved on, it would otherwise cut straight across the prop the spot went round.
  // Every prop, not the owner's 8 m working set: a dog left far behind walked straight through a hedge.
  const keepClear=p=>{pushOut(p,DOG_R+MARGIN/2,index);return p;};
  return {index,step,keepClear,reset(){vx=NaN;last=null;lateralState=0;sepState=0;pushState=[0,0];headState=null;lastOwner=null;for(const d of dogs){d.shift=0;d.scale=1;d.pick=null;d.off=[0,0];d.hold=0;}}};
}

// Debug overlay: one LineSegments object of obstacle circles (and three marker rings).
export function createAvoidDebug(T,parent,circles,toScene,cx,cy){
  const seg=16,pos=[];
  const ring=(x,y,z,r)=>{for(let i=0;i<seg;i++){
    const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;
    pos.push(x+Math.cos(a)*r,y,z+Math.sin(a)*r,x+Math.cos(b)*r,y,z+Math.sin(b)*r);}};
  for(const o of circles){const [x,y,z]=toScene(o.x,o.y??0,o.z);ring(x-cx,y+12,z-cy,o.r*100);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:0xff2244,depthTest:false,transparent:true}));
  lines.renderOrder=120;lines.frustumCulled=false;parent.add(lines);
  const actors=[[OWNER_R,0x22ddff],[DOG_R,0x77ff33],[DOG_R,0xffdd33]].map(([r,color])=>{
    const p=[];for(let i=0;i<24;i++){const a=i/24*Math.PI*2;p.push(Math.cos(a)*r*100,0,Math.sin(a)*r*100);}
    const m=new T.LineLoop(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(p,3)),
      new T.LineBasicMaterial({color,depthTest:false,transparent:true}));
    m.renderOrder=121;m.frustumCulled=false;parent.add(m);return m;
  });
  return {
    place(points){points.forEach((p,i)=>actors[i]?.position.set(p[0]-cx,p[1]+14,p[2]-cy));},
    show(on){lines.visible=on;actors.forEach(a=>{a.visible=on;});},
    dispose(){parent.remove(lines);g.dispose();lines.material.dispose();
      actors.forEach(a=>{parent.remove(a);a.geometry.dispose();a.material.dispose();});}
  };
}

// Ground contact for a walking dog. `height(x,z)` is the terrain/sidewalk height under (x,z)
// in the same units as x,z,length,width (the journey player passes scene centimetres). The
// four paws are sampled; the dog is pitched and rolled (pitch <= 0.35 rad along the track, roll <= 0.15 rad, so a bank or stair edge
// never makes the dog lie on a wall) onto that plane and lifted just enough that every paw, measured where it
// really lands after the tilt, sits on or above the surface: it never sinks into a slope
// nor floats above a smooth one. Heading is the facing in radians (local +X = (cos h, sin h)).
export function dogGroundPose(height,x,z,heading,{length=58,width=23.5}={}){
  const fx=Math.cos(heading),fz=Math.sin(heading),lx=-fz,lz=fx;
  const fore=.19*length,hind=-.27*length,side=.2*width;
  const at=(u,v,cp=1,sp=0,cr=1,sr=0)=>{
    const px=u*cp+v*sr*sp,pz=v*cr;
    return height(x+fx*px+lx*pz,z+fz*px+lz*pz);
  };
  // Four scalar heights instead of a point list, mapped samples and four reductions.
  const fl=at(fore,-side),fr=at(fore,side),hl=at(hind,-side),hr=at(hind,side);
  const pitch=clamp(Math.atan2((fl+fr)/2-(hl+hr)/2,(.19+.27)*length),-.35,.35);
  const roll=clamp(Math.atan2((fl+hl)/2-(fr+hr)/2,width*.4),-.15,.15);
  const sp=Math.sin(pitch),cp=Math.cos(pitch),sr=Math.sin(roll),cr=Math.cos(roll);
  // Rotation order is yaw, then pitch about local Z, then roll about local X. Each paw is
  // judged at its tilted position, fore and aft of its centre by a toe's width.
  const reach=length*.025;
  let y=-Infinity;
  for(let i=0;i<4;i++){
    const centre=i<2?fore:hind,v=i%2?side:-side;
    for(let j=-1;j<=1;j++){
      const u=centre+j*reach;
      y=Math.max(y,at(u,v,cp,sp,cr,sr)-(u*sp-v*sr*cp));
    }
  }
  return {y,pitch,roll};
}

// Hillside formation. When the ground beside the path is much higher or lower than the path
// itself (|dh| > 15 units, or a lateral slope over 20 degrees; `unit` is 1 for centimetres,
// .01 for metres) the dogs must not wade off into the bank: `dogSqueeze` returns 0..1, how far
// a dog's side offset is pulled in. It depends only on the terrain, so it is continuous along
// the path; callers add time smoothing. `pathPoint` is the spot on the path the dog hangs off (its
// trail point) and `dog` its nominal [x,z] beside it; `side` is the nominal lateral offset.
export function dogSqueeze(height,pathPoint,dog,side,unit=1){
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  const dh=Math.abs(height(dog[0],dog[1])-height(pathPoint[0],pathPoint[1]))/unit;
  const slope=Math.atan2(dh,Math.abs(side)/unit||1);
  return Math.max(smooth(8,15,dh),smooth(15*Math.PI/180,20*Math.PI/180,slope));
}
// Mapped stairs are too narrow for the dogs beside him: true within `margin` metres of a flight's tread edge.
export function stairsIndex(roads,margin=1){
  const segs=(roads??[]).filter(r=>r.k==='steps').flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b,r.w/2+margin]));
  return (x,z)=>segs.some(([a,b,reach])=>segmentDistance(x,z,a[0],a[1],b[0],b[1])<reach);
}
// Single file: dog 0 (瑪吉) just ahead of the owner on the left, dog 1 (莎拉) just behind on the
// right, both close to the centreline. `back` is the dog's usual trail point; `dir` the unit
// walking direction [x,z]; distances in the caller's units.
export function singleFileSpot(index,owner,dir,back,{ahead=45,lateral=10}={}){
  const nx=-dir[1],nz=dir[0],sign=index?1:-1;
  const base=index?back:[owner[0]+dir[0]*ahead,owner[1]+dir[1]*ahead];
  return [base[0]+nx*sign*lateral,base[1]+nz*sign*lateral];
}
