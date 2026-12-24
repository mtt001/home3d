// Keeps the walking party off the carriageway, whatever the dogs do (world metres: x east, z south).
// A walker may never stand farther into a road than the walked path does at that place: on a pavement that means
// KEEP inside the kerb; on a zebra crossing, or a lane without a pavement, as far out as the path itself goes.
import {followStep} from './journey_continuity.js';

export const KEEP=.2;
const ROADS=new Set(['primary','secondary','tertiary','residential','service','unclassified','trunk']);
const CELL=16,STEP=.1,SLACK=.02,WINDOW=7;

export const BY_HIS_FEET=.35,BESIDE=.5,LAG=1.6,NEAR=1.2,LEAD=1;
export const STUCK=.5,ROOM=40;
export const SLIGHT=.1;                             // metres past the rule still counted as inside (the margin is .2)
export const SQUEEZE=1;                             // seconds he ignores the props once stuck
const apart=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
export function createKerb(world){
  const cells=new Map(),key=(u,v)=>u+','+v;
  const add=(a,b,half,road)=>{
    for(let u=Math.floor((Math.min(a[0],b[0])-half-1)/CELL);u<=Math.floor((Math.max(a[0],b[0])+half+1)/CELL);u++)
      for(let v=Math.floor((Math.min(a[1],b[1])-half-1)/CELL);v<=Math.floor((Math.max(a[1],b[1])+half+1)/CELL);v++){
        let cell=cells.get(key(u,v));if(!cell)cells.set(key(u,v),cell={roads:[],walks:[]});
        (road?cell.roads:cell.walks).push({a,b,half});
      }
  };
  for(const r of world.roads??[])if(!r.br&&ROADS.has(r.k))for(let i=1;i<r.p.length;i++)add(r.p[i-1],r.p[i],r.w/2,true);
  for(const s of world.sidewalks??[])for(const [i] of s.spans??s.p.slice(1).map((_,i)=>[i]))add(s.p[i],s.p[i+1],s.w/2,false);
  const gap=(x,z,a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
  };
  // How far inside a carriageway a point is (negative: outside). A mapped pavement is never road.
  function depth(x,z){
    const cell=cells.get(key(Math.floor(x/CELL),Math.floor(z/CELL)));if(!cell)return -1;
    let deep=-1;
    for(const s of cell.roads)deep=Math.max(deep,s.half-gap(x,z,s.a,s.b));
    if(deep<=-KEEP)return deep;
    for(const s of cell.walks)if(gap(x,z,s.a,s.b)<=s.half)return -1;
    return deep;
  }
  // The guard along one walked path: `path` in world metres, `lengths` the metres walked at each of its points.
  function along(path,lengths){
  const memos=new WeakMap();                       // per dog, carried from each place to the next
  function pointAt(d){
    let lo=1,hi=path.length-1;
    while(lo<hi){const mid=lo+hi>>1;if(lengths[mid]<d)lo=mid+1;else hi=mid;}
    const a=path[lo-1],b=path[lo],t=Math.max(0,Math.min(1,(d-lengths[lo-1])/(lengths[lo]-lengths[lo-1]||1)));
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  }
  // The place on the path (metres along it) nearest to (x,z), looked for around `at`.
  function nearest(x,z,at){
    let lo=1,hi=path.length-1;
    while(lo<hi){const mid=lo+hi>>1;if(lengths[mid]<at-WINDOW)lo=mid+1;else hi=mid;}
    let best=Infinity,along=at;
    for(let i=lo;i<path.length&&lengths[i-1]<=at+WINDOW;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
      const d=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
      if(d<best){best=d;along=lengths[i-1]+(lengths[i]-lengths[i-1])*t;}
    }
    return Math.max(at-WINDOW,Math.min(at+WINDOW,along));   // (path legs can be long)
  }
  // (x,z) if a walker may stand there, else the farthest allowed spot on the way to it from the path. `at` is how far
  // the party has walked; with `hold` (waiting at a red light) nobody goes farther out than where the owner stands.
  // A dog (`dog`) pulled back onto him steps a little further along the path instead.
  function keep(x,z,at,hold=false,dog=false){
    let along=nearest(x,z,at),q=pointAt(along);
    let limit=Math.max(-KEEP,depth(q[0],q[1])+SLACK);
    if(hold){
      const owner=pointAt(at),most=Math.max(-KEEP,depth(owner[0],owner[1])+SLACK);
      while(limit>most&&Math.abs(along-at)>STEP){
        along+=along<at?STEP:-STEP;q=pointAt(along);limit=Math.max(-KEEP,depth(q[0],q[1])+SLACK);
      }
      limit=Math.min(limit,most);
    }
    const dx=x-q[0],dz=z-q[1],n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/STEP));
    let ux=q[0],uz=q[1];
    for(let k=1;k<=n;k++){
      const px=q[0]+dx*k/n,pz=q[1]+dz*k/n;
      if(depth(px,pz)>limit){
        const owner=pointAt(at);
        return dog&&Math.hypot(ux-owner[0],uz-owner[1])<BY_HIS_FEET?
          pointAt(at+(hold||along<at?-BESIDE:BESIDE)):[ux,uz];
      }
      ux=px;uz=pz;
    }
    return [x,z];
  }
  // Where a dog at `from` should head for on the way to (x,z). A dog left far behind him is led along the path
  // (round the corner, not across it).
  function aim(from,x,z,at,hold=false){
    const to=keep(x,z,at,hold,true);
    if(!from)return to;
    const owner=pointAt(at);
    if(Math.hypot(from[0]-owner[0],from[1]-owner[1])<=LAG||Math.hypot(from[0]-to[0],from[1]-to[1])<=LAG)return to;
    const mine=nearest(from[0],from[1],at),his=nearest(to[0],to[1],at);
    if(Math.abs(his-mine)<=LEAD)return to;
    return pointAt(mine+(his>mine?LEAD:-LEAD));
  }
  // One frame of a dog on the walk (scene places [x,y,z], centimetres): from `prev` towards `target` at no more than
  // `rate`, with `adjust` (the prop avoidance) and the other dog (`mate`) taken into account. Nothing here moves a dog
  // faster than `rate`: a dog found out in the road walks back.
  function step({prev,target,at,hold,seconds,rate,toWorld,toScene,adjust,mate}){
    const flat=p=>{const [x,,z]=toWorld(...p);return [x,z];};
    const moved=(p,[x,z])=>{const q=toScene(x,0,z);return [q[0],p[1],q[2]];};
    const eased=prev&&seconds>0&&seconds<=.5;       // not when scrubbing: then he is simply there
    const owner=moved(target,pointAt(at));
    const from=eased?flat(prev):null,left=!!from&&apart(prev,owner)>LAG*100;
    const memo=(eased&&memos.get(prev))||{best:Infinity,since:0,out:0,through:false,passing:0,side:0};
    if(!memo.out&&!(from&&apart(prev,owner)>NEAR*100)){memo.best=Infinity;memo.since=0;memo.through=false;}
    const clear=memo.through?null:adjust;           // no way round for a second: he squeezes past
    let want=moved(target,aim(from,...flat(target),at,hold));
    if(mate&&apart(want,mate)<ROOM){                 // the other dog has that spot: one along the path instead
      // Of the spots round that dog where one may stand (and not at his feet), the nearest to where this one wants to be.
      const [mx,mz]=flat(mate),[ox,oz]=pointAt(at),[tx,tz]=flat(target);let best=Infinity;
      for(const r of [ROOM*1.15,ROOM*1.8])for(let k=0;k<12;k++){
        const x=mx+Math.cos(k*Math.PI/6)*r/100,z=mz+Math.sin(k*Math.PI/6)*r/100,d=Math.hypot(x-tx,z-tz);
        if(d>=best||Math.hypot(x-ox,z-oz)<BY_HIS_FEET)continue;
        const to=keep(x,z,at,hold,true);
        if(to[0]===x&&to[1]===z){best=d;want=moved(target,to);}
      }
    }
    clear?.(want);                                   // where he heads is never inside a prop
    let next=[...(followStep(prev,want,seconds,rate)??want)];
    const free=p=>{const q=[...p];clear?.(q);return apart(p,q)<.1;};
    const straight=[...next];
    clear?.(next);
    if(eased&&clear){
      // Pushed back by a prop: try a step to one side of it, keeping to the side first chosen.
      const pace=rate*seconds,gain=apart(prev,want)-apart(next,want);
      if(apart(prev,want)>pace&&gain<pace*.5&&!free(straight)){
        const heading=Math.atan2(want[2]-prev[2],want[0]-prev[0]);
        const his=Math.sign((want[0]-prev[0])*(owner[2]-prev[2])-(want[2]-prev[2])*(owner[0]-prev[0]))||1;
        const first=memo.side||his;
        const astray=p=>{const q=flat(p),to=keep(q[0],q[1],at,hold,true);return Math.hypot(to[0]-q[0],to[1]-q[1]);};
        search:for(const side of [first,-first])for(const turn of [.5,1,1.5,2]){
          const a=heading+side*turn,p=[prev[0]+Math.cos(a)*pace,straight[1],prev[2]+Math.sin(a)*pace];
          if(!free(p))continue;
          if(astray(p)>astray(prev)+1e-3)continue;     // never farther out in the road than he already is
          next=p;memo.side=side;break search;
        }
      }
    }
    // (held by a prop counts from nearer in, so that he starts round it before he is far behind)
    if(left||!!from&&apart(prev,owner)>NEAR*100&&!free(straight)){
      const d=apart(next,owner);
      if(d<memo.best-15){memo.best=d;memo.since=0;}
      else if((memo.since+=seconds)>STUCK)memo.through=true;
    }
    const here=flat(next),legal=keep(here[0],here[1],at,hold,true);
    // (not when going back would take him away from where he is heading: round a corner he would never get away)
    const aimed=flat(want),far=p=>Math.hypot(p[0]-aimed[0],p[1]-aimed[1]);
    if((legal[0]!==here[0]||legal[1]!==here[1])&&(!eased||far(legal)<=far(here)+.01)){
      const back=moved(next,legal);
      next=eased?[...followStep(prev,back,seconds,rate)]:back;
    }
    const stood=flat(next),should=keep(stood[0],stood[1],at,hold,true);
    memo.out=Math.hypot(should[0]-stood[0],should[1]-stood[1])>SLIGHT?memo.out+seconds||0:0;
    if(memo.out>STUCK)memo.through=true;            // something holds him out there: the way back comes first
    // Two dogs never walk in one another: he gives way, still at his own pace.
    if(mate&&apart(next,mate)<ROOM){
      let dx=next[0]-mate[0],dz=next[2]-mate[2],d=Math.hypot(dx,dz);
      if(d<1){const a=pointAt(at),b=pointAt(at+.5),[u,v]=flat(moved(target,a)),[p,q]=flat(moved(target,b));dx=-(q-v);dz=p-u;d=Math.hypot(dx,dz)||1;}
      let turn=0;
      if(eased){                                      // and works round him towards where he is going
        const u=Math.atan2(dz,dx),v=Math.atan2(want[2]-mate[2],want[0]-mate[0]);
        const diff=Math.atan2(Math.sin(v-u),Math.cos(v-u)),most=rate*seconds*.7/ROOM;
        turn=Math.max(-most,Math.min(most,diff));
      }
      const c=Math.cos(turn),n=Math.sin(turn);
      const room=[mate[0]+(dx*c-dz*n)/d*ROOM,next[1],mate[2]+(dx*n+dz*c)/d*ROOM];
      next=eased?[...followStep(prev,room,seconds,rate)]:room;
    }
    // Squeezing past lasts a second, no more; if he is still held up it starts again.
    if(memo.through&&(memo.passing+=seconds||0)>=SQUEEZE){
      memo.through=false;memo.passing=0;memo.since=0;memo.out=0;memo.best=Infinity;
    }
    // prop, way round and road together never move him faster than a trot, whatever the frame rate
    if(eased)next=[...followStep(prev,next,seconds,rate)];
    memos.set(next,memo);
    return next;
  }
  return {keep,pointAt,aim,step,squeezing:dog=>!!memos.get(dog)?.through};
  }
  return {depth,along};
}
