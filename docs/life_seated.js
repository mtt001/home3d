// What a seated man does between the scripted motions of TV, iPad, book and desk: now and then he
// shifts his weight, moves a foot, lets his free hand settle elsewhere and looks over at a dog.
// Everything but the dog's direction is a pure function of the scene time, so a replay repeats it,
// and nothing is allocated per frame. Breathing is life_alive's job.

// `period`, `from`: the scene's own script repeats every `period` s; from beat `from` it leaves him
// alone for `quiet` s. `every` + `spread`: script cycles between two weight shifts (18 to 42 s).
export const SEATED={
  tv:{period:10,from:7.2,quiet:4,every:3,spread:2,hand:true},
  pad:{period:9,from:7.2,quiet:3.8,every:3,spread:2},
  read:{period:10,from:9,quiet:4,every:3,spread:2},
  desk:{period:6,from:5.1,quiet:1.8,every:5,spread:3}   // typing runs on (t+5)%6
};
const SPOTS=[null,[-24,0,50],[-13,13,60]];   // [right, forward, up] cm
const SHIFT=3,STEP=1.3,EYE_LEAD=.22,TURN=.95;

const ease=x=>{const k=x<0?0:x>1?1:x;return k*k*(3-2*k);};
const pulse=(t,a,b,r)=>ease((t-a)/r)*ease((b-t)/r);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// 0..1, the same for the same scene, channel and count.
export function chance(scene,channel,n){
  let h=Math.imul(n+1,0x9e3779b1)^Math.imul(channel+7,0x85ebca6b)^Math.imul(scene.length*31+scene.charCodeAt(0),0xc2b2ae35);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
// When the n-th slow change of a channel starts: always at the beginning of a quiet stretch.
export function onset(id,channel,n){
  const s=SEATED[id];
  return s.from+s.period*(n*s.every+(channel%s.every)+Math.floor(chance(id,channel,n)*s.spread));
}
// Number of the last change that has started by `t` (-1: none yet).
function count(id,channel,t){
  const s=SEATED[id];
  let n=Math.floor(t/(s.period*s.every))+1;
  while(n>=0&&onset(id,channel,n)>t)n--;
  return n;
}
const between=(id,channel,n,lo,hi)=>n<0?0:lo+(hi-lo)*chance(id,channel,n);

/** Trunk, pelvis, feet and free hand at scene time `t`, into `out`. */
export function seatedPose(id,t,out){
  // Pelvis (cm to his right) with the trunk going the same way (rad).
  let n=count(id,1,t),k=n<0?0:ease((t-onset(id,1,n))/SHIFT);
  const mix=(ch,a)=>{const was=a(n-1,ch),is=a(n,ch);return was+(is-was)*k;};
  const side=(m,ch)=>m<0?0:(m%2?-1:1)*between(id,ch,m,.6,1);
  const lean=mix(11,side);
  out.hip=2.6*lean;
  out.leanZ=.04*lean;
  out.leanX=mix(12,(m,ch)=>between(id,ch,m,-.022,.035));
  out.twist=mix(13,(m,ch)=>between(id,ch,m,-.045,.045));
  // One foot at a time: lifted, carried and set down. It never moves while it is on the floor.
  n=count(id,2,t);
  const u=n<0?1:(t-onset(id,2,n))/STEP,carry=ease((u-.15)/.7);
  const moving=n<0?-1:n%2;
  for(let i=0;i<2;i++){
    // The other foot keeps what it was given the time before.
    const last=n<0?-1:i===moving?n:n-1,before=last-2;
    const f=m=>between(id,21+i,m,-3,7),s=m=>between(id,23+i,m,-.5,3);
    const a=i===moving?carry:1;
    out.footF[i]=f(before)+(f(last)-f(before))*a;
    out.footS[i]=s(before)+(s(last)-s(before))*a;
    out.footLift[i]=i===moving&&u<1?2.4*Math.sin(Math.PI*Math.max(0,u)):0;
  }
  // The free hand: where the scene has it (0, by the knee), beside his hip on the cushion (1)
  // or further in along the thigh (2). `handAt` is in the avatar frame like the scene's own points.
  out.handK=0;
  if(SEATED[id].hand){
    n=count(id,3,t);
    if(n>=0){
      const move=ease((t-onset(id,3,n))/1.6);
      const at=m=>m<0?0:(Math.floor(chance(id,31,0)*3)+m+1)%3;
      const was=at(n-1),is=at(n);
      out.handK=(was?1:0)+((is?1:0)-(was?1:0))*move;
      const a=SPOTS[was||is||1],b=SPOTS[is||was||1],w=was&&is?move:is?1:0;
      for(let i=0;i<3;i++)out.handAt[i]=a[i]+(b[i]-a[i])*w;
      out.handLift=was===is?0:4*Math.sin(Math.PI*move);
    }
  }
  return out;
}

/** How far the head is turned towards a dog in this quiet stretch (0..1), and its count. */
export function glance(id,t,lead,out){
  const s=SEATED[id],at=t+lead-s.from,n=Math.floor(at/s.period),beat=at-n*s.period;
  const ramp=Math.min(.7,s.quiet*.3),hold=Math.min(s.quiet-2*ramp,1+2*chance(id,41,n));
  out.n=n;
  out.k=n<1||chance(id,42,n)>.55?0:pulse(beat,0,2*ramp+hold,ramp);
  return out;
}

export function createSeated(T,root){
  const out={on:false,hip:0,leanX:0,leanZ:0,twist:0,footF:[0,0],footS:[0,0],footLift:[0,0],
    handK:0,handLift:0,handAt:[0,0,0],look:0,yaw:0,eyeYaw:null};
  const head={n:0,k:0},eyes={n:0,k:0},face=new T.Vector3(),axis=new T.Vector3(),q=new T.Quaternion();
  const zero=()=>{
    out.on=false;out.hip=out.leanX=out.leanZ=out.twist=out.handK=out.handLift=out.look=0;
    out.footF[0]=out.footF[1]=out.footS[0]=out.footS[1]=out.footLift[0]=out.footLift[1]=0;
    out.eyeYaw=null;
  };
  let latched=null,scene=null;
  // The dog worth looking at: near him, or on the move a little further off.
  function find(dogs,x,y,heading){
    let best=Infinity,turn=null;
    for(let i=0;i<(dogs?.length||0);i++){
      const d=dogs[i],dx=d.x-x,dy=d.y-y,far=Math.hypot(dx,dy),moving=d.speed>5;
      if(!(far<(moving?420:260)))continue;
      const yaw=-Math.atan2(Math.cos(heading)*dx+Math.sin(heading)*dy,Math.sin(heading)*dx-Math.cos(heading)*dy);
      const rank=moving?far*.5:far;
      if(Math.abs(yaw)<1.75&&Math.abs(yaw)>.12&&rank<best){best=rank;turn=Math.max(-TURN,Math.min(TURN,yaw));}
    }
    return turn;
  }
  return {
    out,
    /** Before the pose is built. `still` (reduced motion) leaves only the breathing. */
    plan(life,dogs,x,y,heading,still){
      const kind=life&&life.seat&&SEATED[life.id];
      if(!kind||still||!(life.weight>0)||!Number.isFinite(life.t)){zero();return out;}
      const g=ease(life.weight),t=life.t;
      if(scene!==life.id){scene=life.id;latched=null;}
      seatedPose(life.id,t,out);
      out.on=true;out.hip*=g;out.leanX*=g;out.leanZ*=g;out.twist*=g;out.handK*=g;
      for(let i=0;i<2;i++){
        // Back to where he stands up from, again off the floor while it goes.
        const off=Math.min(1,Math.hypot(out.footF[i],out.footS[i])/2);
        out.footLift[i]=out.footLift[i]*g+2.2*off*Math.sin(Math.PI*g);
        out.footF[i]*=g;out.footS[i]*=g;
      }
      glance(life.id,t,0,head);glance(life.id,t,EYE_LEAD,eyes);
      if(!head.k&&!eyes.k)latched=null;
      else if(latched?.n!==eyes.n){
        latched??={n:0,yaw:null};
        latched.n=eyes.n;latched.yaw=find(dogs,x,y,heading);
      }
      const back=life.remoteReturn==null?1:1-ease(life.remoteReturn/.6);
      const to=latched?.yaw;
      out.look=to==null?0:head.k*g*back;
      out.yaw=to??0;
      out.eyeYaw=to==null||!(eyes.k>0)?null:to*(eyes.k-.7*head.k)*g*back;
      return out;
    },
    /** After the scene has aimed his head: turn it from there towards the dog. */
    aim(arms,neck,skull,life){
      // A lap dog or the wave at the desk have his head already.
      if(!out.on||!out.look||!neck||!skull||life?.companion||life?.pause||life?.readerGlance)return;
      // Where the face points now, as a turn from straight ahead (left positive).
      face.set(0,0,1).transformDirection(skull.matrixWorld).applyQuaternion(q.copy(root.quaternion).invert());
      const turn=wrap(out.yaw-Math.atan2(-face.x,-face.z))*out.look;
      axis.set(0,1,0);
      arms.turn(neck,q.setFromAxisAngle(axis,.4*turn));
      arms.turn(skull,q.setFromAxisAngle(axis,.6*turn));
      // A small nod down to her.
      axis.set(1,0,0).applyQuaternion(root.quaternion).applyAxisAngle(face.set(0,1,0),turn);
      arms.turn(skull,q.setFromAxisAngle(axis,-.17*out.look));
    }
  };
}
