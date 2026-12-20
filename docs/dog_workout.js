// Local workout coordinates are centimetres: forward follows FPV yaw, right is positive.
import {SPACE} from './avatar_exercise.js';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const directions=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
const floorMoves=new Set(['plank','pushup']);
const sequences=[
  ['bow','zoom','watch','bounce','zoom','bow','watch','bounce'],
  ['watch','bounce','bow','zoom','watch','bow','bounce','zoom']
];
const PAD=15, REACH=36; // nose / curled tail beyond root, independent of heading

// Keep the normal furniture/door grid intact. Reuse the workout graph until the
// spot changes or a furniture edit replaces nav. No straight-line shortcuts.
function graph(nav,step,w){
  const {ahead,behind,half}=w.space??SPACE;
  const {x,y}=w;
  const s=Math.sin(w.yaw),c=Math.cos(w.yaw);
  function local(p){
    const dx=p.x-x,dy=p.y-y;
    const f=dx*s-dy*c,r=dx*c+dy*s;
    const a=Math.max(f-ahead,-behind-f),b=Math.abs(r)-half;
    return {f,r,edge:Math.hypot(Math.max(0,a),Math.max(0,b)),
      clearance:Math.hypot(Math.max(0,a-PAD),Math.max(0,b-PAD))+Math.min(0,Math.max(a-PAD,b-PAD))};
  }
  const cells=new Map();
  for(const id of nav.cells){
    const point={id,x:nav.minX+id%nav.cols*step,y:nav.minY+Math.floor(id/nav.cols)*step};
    cells.set(id,{...point,...local(point),links:[]});
  }
  function clear(p,q){
    // Distance is 1-Lipschitz. Check the whole edge, including rotated corners.
    const n=Math.max(1,Math.ceil(dist(p,q)/4));
    for(let j=0;j<=n;j++){
      if(local({x:p.x+(q.x-p.x)*j/n,y:p.y+(q.y-p.y)*j/n}).clearance<REACH+2)return false;
    }
    return true;
  }
  for(const p of cells.values())for(const [x,y] of directions){
    const q=cells.get(p.id+x+y*nav.cols);
    if(!q||Math.abs(p.x-q.x)>step||x&&y&&(!cells.has(p.id+x)||!cells.has(p.id+y*nav.cols)))continue;
    if(p.clearance<REACH+2?q.clearance>=p.clearance-.001:clear(p,q))p.links.push(q);
  }
  function route(pos,score){
    const l=local(pos);
    let root=null;
    for(const p of cells.values()){
      if(dist(pos,p)>step*1.45||root&&dist(pos,p)>=dist(pos,root))continue;
      if(l.clearance<REACH+2?p.clearance>=l.clearance-.001:clear(pos,p))root=p;
    }
    if(!root)return [];
    const queue=[root],prev=new Map([[root,null]]);
    let best=null,cost=Infinity;
    for(let i=0;i<queue.length;i++){
      const p=queue[i];
      if(p.clearance>=REACH+2){
        const value=score(p);
        if(value<cost){cost=value;best=p;}
      }
      for(const q of p.links)if(!prev.has(q)){prev.set(q,p);queue.push(q);}
    }
    const path=[];
    for(let p=best;p;p=prev.get(p))path.push(p);
    return path.reverse();
  }
  return {local,route,ahead,focus:f=>({x:x+s*f,y:y-c*f})};
}

export function createWorkout(step){
  let current,key,g;
  const dogs=new Map();
  function begin(nav,w){
    const values=[w.x,w.y,w.yaw,w.space?.ahead,w.space?.behind,w.space?.half].join('/');
    if(current===nav&&values===key)return;
    current=nav;key=values;g=graph(nav,step,w);dogs.clear();
  }
  function update(a,pose,w,dt,onBark){
    let d=dogs.get(a.index);
    if(!d){
      d={agent:a,index:0,t:0,queue:[],speed:0,angle:a.item.angle||0};
      dogs.set(a.index,d);
      a.path=[];a.pathIndex=0;a.goal=a.nextAction=null;a.state='stand';a.speed=a.speedTarget=0;
    }
    const i=a.index%2,side=i?1:-1,move=w.move?.id??w.move;
    const low=floorMoves.has(move),rest=move==='rest',jacks=move==='jacks';
    const face=Math.min(g.ahead-6,163);
    const nose=g.focus(face);
    const focus=low?nose:g.focus(12);
    const p=a.item;
    const other=dogs.get(a.index===0?1:0);
    const changed=d.move!==move&&!d.flying;
    const escaping=g.local(p).clearance<REACH+2;
    function plan(kind){
      d.kind=kind;d.queue=[];d.t=0;d.duration=1.6+a.random()*1.8+i*.34;
      const zoom=kind==='zoom';
      const goalF=low?face:rest?12:36+a.random()*92;
      const goalR=side*(w.space??SPACE).half;
      let from=p;
      const start=g.local(p);
      const points=zoom?[[start.f+side*64,117],[start.f+side*37,156],[start.f-side*25,115],[start.f,77]]:
        [[goalF,rest?63:68+a.random()*34]];
      for(const [f,r] of points){
        const path=g.route(from,q=>{
          if(kind==='exit')return dist(p,q)+Math.max(0,61-q.edge);
          const mate=other?.target??other?.agent.item;
          const separation=mate?Math.max(0,72-dist(q,mate))*5+Math.max(0,55-dist(q,other.agent.item))*4:0;
          // Approach the forehead from the end of the mat if it is accessible.
          // In the furnished living room a side approach is often the only one.
          if(kind==='sniff')return dist(q,nose)+separation+Math.abs(q.r-side*12)*.18;
          const flank=Math.min(Math.abs(q.r-goalR-side*r),Math.abs(q.r+goalR+side*r)+48);
          return Math.abs(q.f-clamp(f,-5,g.ahead+40))+flank+separation+
            Math.max(0,q.edge-170)*6+Math.max(0,60-q.edge)*6;
        });
        if(!path.length)break;
        if(dist(from,path[0])<.01)path.shift();
        d.queue.push(...path);from=d.queue.at(-1)??from;
      }
      d.target=from;
    }
    if(changed){d.move=move;d.first=true;}
    if(!d.kind||changed||(!d.queue.length&&d.t>=d.duration)){
      let next;
      if(escaping)next='exit';
      else if(rest)next=i?'down':'sit';
      else if(d.first&&low)next=i?'watch':'sniff';
      else if(d.first&&jacks)next=i?'bark-hop':'bow';
      else{
        do{
          next=sequences[i][d.index++%sequences[i].length];
          if(low&&next==='bow')next='sniff';
          if(jacks&&next==='bounce')next='bark-hop';
        }while(next===d.kind||next===other?.kind);
      }
      if(!escaping)d.first=false;
      if(next!==d.kind||escaping)plan(next);
    }
    const zoom=d.kind==='zoom',targetSpeed=zoom?158:115;
    d.speed=clamp(d.queue.length?d.speed+dt*420:0,0,targetSpeed);
    let budget=d.speed*dt;
    while(d.queue.length&&budget>1e-6){
      const q=d.queue[0],length=dist(p,q);
      if(length<.001){d.queue.shift();continue;}
      const fraction=Math.min(1,budget/length);
      // Yield to the other dog in a narrow aisle. A stalled loop is abandoned,
      // so the next action can choose a free place instead of pushing through.
      const mate=other?.agent.item;
      if(!escaping&&mate&&dist(p,mate)<49&&dist(q,mate)<dist(p,mate)){
        d.queue.length=0;d.speed=0;break;
      }
      d.angle=Math.atan2(q.y-p.y,q.x-p.x);
      p.x+=(q.x-p.x)*fraction;p.y+=(q.y-p.y)*fraction;budget-=length*fraction;
      if(fraction===1)d.queue.shift();
    }
    const running=d.queue.length>0;
    if(!running){
      d.t+=dt;d.angle=Math.atan2(focus.y-p.y,focus.x-p.x);
      if(d.kind==='exit'||zoom)d.duration=.12;
    }
    p.angle=(p.angle||0)+clamp(wrap(d.angle-(p.angle||0)),-dt*6,dt*6);
    const kind=d.kind,hop=kind==='bounce'||kind==='bark-hop';
    const phase=clamp((d.t-.19)/.48,0,1);
    const lift=hop&&!running&&phase<1?Math.sin(Math.PI*phase)**2*(kind==='bounce'?10:16):0;
    const state=running?'walk':({bow:'stretch',watch:'sit',sniff:'down',down:'down',sit:'sit'}[kind]??'stand');
    if(kind==='bark-hop'&&!d.flying&&lift>.01)onBark?.(p.id);
    d.flying=lift>.01;
    Object.assign(pose,{id:p.id,x:p.x,y:p.y,heading:p.angle,workout:kind,activity:running&&!zoom?'approach':kind,
      focus,actionTime:d.t,state,phase:a.phase,speed:running?d.speed:0,role:null,standImmediate:false,
      excitement:rest?.17:kind==='bow'||hop||zoom?1:.59,elevation:lift,flight:hop?phase:0,airborne:lift>.01});
    a.phase=(a.phase+pose.speed*dt*.18)%(2*Math.PI);
  }
  // Keep the remainder of an in-flight hop even if FPV ends the routine.
  function land(pose,dt){
    if(!pose.workout||!pose.airborne)return false;
    const flight=Math.min(1,pose.flight+dt/.48);
    const height=pose.workout==='bounce'?10:16;
    Object.assign(pose,{flight,elevation:flight<1?height*Math.sin(Math.PI*flight)**2:0,
      airborne:flight<1,workout:flight<1?pose.workout:null});
    return true;
  }
  function stop(poses){
    if(!current)return;
    for(const {agent:a} of dogs.values()){
      a.state='idle';a.until=a.clock+.45+a.index*.3;
    }
    for(const p of poses)if(!p.airborne)p.workout=null;
    current=g=null;dogs.clear();
  }
  return {begin,update,stop,land};
}
