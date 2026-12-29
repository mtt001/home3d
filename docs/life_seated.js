// What a seated man does between the scripted motions of TV, iPad, book and desk: now and then he
// shifts his weight, moves a foot, lets his free hand settle elsewhere and looks over at a dog.
// Everything but the dog's direction is a pure function of the scene time, so a replay repeats it,
// and nothing is allocated per frame. Breathing is life_alive's job.

// `period`, `from`: the scene's own script repeats every `period` s; from beat `from` it leaves him
// alone for `quiet` s. `every` + `spread`: script cycles between two weight shifts (18 to 42 s).
export const SEATED={
  tv:{period:10,from:7.2,quiet:4,every:3,spread:2},
  pad:{period:9,from:7.2,quiet:3.8,every:3,spread:2},
  read:{period:10,from:9,quiet:4,every:3,spread:2},
  music:{period:10,from:6,quiet:4,every:3,spread:2},
  desk:{period:6,from:5.1,quiet:1.8,every:5,spread:3}   // typing runs on (t+5)%6
};
const SPOTS=[null,[-24,0,50],[-13,13,60]];   // [right, forward, up] cm
// How he sits, not only what moves: the pelvis rolled back, the upper back round, one foot ahead of the
// other and the knees apart (a seated man's feet are 26 to 40 % of a leg length apart, CMU 13_01, 14_31).
// He keeps one posture until a later quiet stretch, then settles into the next. cm, radians; [left, right].
// `spine`: abdomen, torso, neck. Slouched, a little more upright on one
// hip, slouched to the other side. Never bent forward: with straight arms he seemed about to get up.
const POSTURES=[
  {footF:[7,-4],footS:[2,3],spine:[-.24,.36,-.1],leanZ:.03,hip:1.4},
  {footF:[-3,8],footS:[3.5,2],spine:[-.17,.32,-.12],leanZ:.05,hip:-1},
  {footF:[4,10],footS:[3,2.5],spine:[-.3,.4,-.1],leanZ:-.055,hip:-2}
];
// What he holds in front of his face leaves no room to bend forward; at the desk he keeps to his work.
const SETTLE={tv:1,pad:.7,read:.3,music:1,desk:.35},UPRIGHT=[0,2,0];
const postureOf=(id,n)=>POSTURES[id==='tv'||id==='music'?n%3:UPRIGHT[n%3]];
const EYE_LEAD=.22,TURN=.95;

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

// A small transfer of weight every other quiet stretch. Jitter its start
// within the stretch while leaving time to settle before the next gesture.
function weightShift(id,t){
  const {from,period}=SEATED[id];
  let n=Math.floor((t-from)/(2*period));
  if(n>=0&&from+2*period*n+1.25*chance(id,51,n)>t)n--;
  return n;
}

const RESTS = [
  [[-12,58,4],[12,58,4]],
  [[-14,58,-4],[12,58,4]],   // high on the thigh; beside the knee it hung in the air
  [[-5,32,-13],[5,32,-13]],
  [[-16,58,13],[12,58,4]],   // further down the thigh; hanging outside the seat it touched the folding chair
];
export function seatedRest(t, out, choice=1) {
  const u=ease((t-2)/3.2);
  // Settle into the chosen rest once per sitting.
  const from=RESTS[0], to=RESTS[choice];
  for(let i=0;i<2;i++)for(let j=0;j<3;j++)
    out[i][j]=from[i][j]+(to[i][j]-from[i][j])*u;
  return out;
}

/** Palm faces down, fingers forward; one hand turns a little outward. */
export function restingHands(T,root){
  const basis=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
    new T.Vector3(1,0,0),new T.Vector3(0,0,-1),new T.Vector3(0,1,0)));
  const up=new T.Vector3(0,1,0),turn=new T.Quaternion(),out=[new T.Quaternion(),new T.Quaternion()];
  const inward=[-1,1].map(side=>{
    const fingers=new T.Vector3(-side,0,0), back=new T.Vector3(0,0,-1);
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3().crossVectors(fingers,back),fingers,back));
  });
  return (t=0,choice=1)=>{
    const u=ease((t-2)/3.2);
    for(let i=0;i<2;i++){
      // Only the interlaced rest turns the palms towards the belly.
      const k=choice===2?u:0;
      out[i].copy(root.quaternion).multiply(turn.setFromAxisAngle(up,i?.18:-.09)).multiply(basis);
      if(k)out[i].slerp(turn.copy(root.quaternion).multiply(inward[i]),k);
    }
    return out;
  };
}

// Where a hand lies: share of the way from hip to knee, cm above the bone (cloth and palm), fingers turned
// inwards. Taken from the drawn leg, which moves with every posture: a fixed spot lay inside it.
const LAY=[null,[[.56,14.5,.22],[.6,13.9,-.1]],null,[[.72,12.4,.12],[.6,13.9,-.1]]], FIST=3;   // cm more with something in the hand
export const LAP_CURL=.9;const PITCH=.14;   // on cloth the fingers lie nearly straight, their tips a little up
const LAP=[.62,[10.6,17.2],4];   // both hands together, the right on the left: share, cm above the bones, cm to each side
/** `at`: the hand in his own frame (cm, z backwards); `turn`: its world direction, unless null. */
export function createLap(T,root){
  const leg=[null,null],hip=[new T.Vector3(),new T.Vector3()],knee=[new T.Vector3(),new T.Vector3()];
  const along=new T.Vector3(),up=new T.Vector3(),fingers=new T.Vector3(),across=new T.Vector3(),m=new T.Matrix4();
  const axis=new T.Vector3(0,1,0);
  function legs(){
    if(!leg[0]?.parent||!leg[1]?.parent)root.traverse(o=>{
      if(!o.isBone)return;
      if(o.name==='UpperLegL')leg[0]=o;else if(o.name==='UpperLegR')leg[1]=o;
    });
    if(!leg[0]||!leg[1])return false;
    for(let i=0;i<2;i++){
      const low=leg[i].children.find(o=>o.isBone);if(!low)return false;
      leg[i].updateWorldMatrix(true,true);
      root.worldToLocal(hip[i].setFromMatrixPosition(leg[i].matrixWorld));root.worldToLocal(knee[i].setFromMatrixPosition(low.matrixWorld));
    }
    return true;
  }
  return (i,choice,at,turn=null,full=false)=>{
    const lay=LAY[choice];
    if(!legs())return false;
    if(!lay){
      // Together over the gap between the thighs.
      for(let n=0;n<2;n++)hip[n].lerp(knee[n],LAP[0]);
      at.copy(hip[0]).add(hip[1]).multiplyScalar(.5);at.x+=i?LAP[2]:-LAP[2];at.y+=LAP[1][i];
      return true;
    }
    const [share,above,inward]=lay[i];
    along.copy(knee[i]).sub(hip[i]).normalize();
    up.set(0,1,0).addScaledVector(along,-along.y).normalize();
    at.copy(hip[i]).lerp(knee[i],share).addScaledVector(up,above+(full?FIST:0));
    if(turn){
      fingers.copy(along).applyAxisAngle(up,i?inward:-inward);
      across.crossVectors(fingers,up);
      fingers.applyAxisAngle(across,PITCH);up.applyAxisAngle(across,PITCH);
      turn.setFromRotationMatrix(m.makeBasis(across,fingers,up)).premultiply(root.quaternion);
    }
    return true;
  };
}

/** Trunk, pelvis, feet and free hand at scene time `t`, into `out`. */
export function seatedPose(id,t,out){
  // Each change has its own recovery inside the same gap in the script.
  const quiet=SEATED[id].quiet;
  const shift=id==='tv'||id==='music';
  let n=shift?weightShift(id,t):count(id,1,t);
  let beat=shift?t-SEATED[id].from-2*SEATED[id].period*n-1.25*chance(id,51,n):t-onset(id,1,n);
  const span=shift?Math.min(2.65,quiet-1.25):quiet;
  const k=n<0?0:pulse(beat,0,span,span*.47);
  const lean=k*(n%2?-1:1)*between(id,11,n,.68,1);
  out.hip=2.6*lean;
  out.leanZ=.04*lean;
  out.leanX=k*between(id,12,n,-.022,.035);
  out.twist=k*between(id,13,n,-.045,.045);
  n=count(id,2,t);
  beat=t-onset(id,2,n);
  // Lift before translating, and again before returning to the mark.
  const u=Math.min(beat,quiet-beat)/Math.min(1.3,quiet*.48);
  for(let i=0;i<2;i++){
    const active=n>=0&&n%2===i&&u>0;
    const carry=active?ease((u-.17)/.66):0;
    out.footF[i]=carry*between(id,21+i,n,-3,5);
    out.footS[i]=carry*between(id,23+i,n,-.5,3);
    out.footLift[i]=active&&u<1?2.4*Math.sin(Math.PI*u):0;
  }
  out.handK=out.handLift=0;
  if(SEATED[id].hand){
    n=count(id,3,t);
    if(n>=0){
      const move=pulse(t-onset(id,3,n),0,quiet,1.65);
      const at=SPOTS[1+n%2];
      out.handK=move;
      for(let i=0;i<3;i++)out.handAt[i]=at[i];
      out.handLift=4*Math.sin(Math.PI*move);
    }
  }
  return out;
}

/** The posture he has settled into at scene time `t`. One foot moves after the other, off the floor. */
export function posture(id,t,out){
  const s=SEATED[id],n=count(id,4,t),k=SETTLE[id]??1;
  // The first one follows sitting down; it does not wait for a gap in the script.
  const at=n<0?t-.5:t-onset(id,4,n),span=n<0?1.9:s.quiet*.9;
  const to=postureOf(id,n+1),from=n<0?null:postureOf(id,n);
  out.moving=n>=0&&at<s.quiet;
  const u=at/span,body=ease(u);
  for(let i=0;i<3;i++)out.spine[i]=k*((from?.spine[i]??0)*(1-body)+to.spine[i]*body);
  out.leanZ=k*((from?.leanZ??0)*(1-body)+to.leanZ*body);
  out.hip=k*((from?.hip??0)*(1-body)+to.hip*body);
  for(let i=0;i<2;i++){
    const v=i?(u-.48)/.5:u/.5,step=ease((v-.17)/.66);
    out.footF[i]=k*((from?.footF[i]??0)*(1-step)+to.footF[i]*step);
    out.footS[i]=k*((from?.footS[i]??0)*(1-step)+to.footS[i]*step);
    // A short step is a low one.
    out.footLift[i]=v>0&&v<1?(.8+.75*k)*Math.sin(Math.PI*v):0;
  }
  return out;
}

/** How far the head is turned towards a dog in this quiet stretch (0..1), and its count. */
export function glance(id,t,lead,out){
  const s=SEATED[id],at=t-s.from,n=Math.floor(at/s.period),beat=at-n*s.period;
  const span=Math.min(s.quiet-EYE_LEAD,1.55+1.45*chance(id,41,n));
  out.n=n;
  out.k=n<1||chance(id,42,n)>.55?0:pulse(beat+lead-EYE_LEAD,0,span,Math.min(.74,span*.45));
  return out;
}

export function createSeated(T,root){
  const base={moving:false,spine:[0,0,0],leanZ:0,hip:0,footF:[0,0],footS:[0,0],footLift:[0,0]};
  let settled=0,last=0,broke=0;
  const out={on:false,spine:[0,0,0],hip:0,leanX:0,leanZ:0,twist:0,footF:[0,0],footS:[0,0],footLift:[0,0],
    rests:[[0,0,0],[0,0,0]],handK:0,handLift:0,handAt:[0,0,0],look:0,yaw:0,eyeYaw:null};
  const head={n:0,k:0},eyes={n:0,k:0},face=new T.Vector3(),axis=new T.Vector3(),q=new T.Quaternion();
  const zero=()=>{
    out.on=false;settled=broke=0;out.spine[0]=out.spine[1]=out.spine[2]=out.hip=out.leanX=out.leanZ=out.twist=out.handK=out.handLift=out.look=0;
    out.footF[0]=out.footF[1]=out.footS[0]=out.footS[1]=out.footLift[0]=out.footLift[1]=0;
    out.eyeYaw=null;
  };
  let target=null,cycle=-1,scene=null,tvSittings=0,musicSittings=0;
  // The dog worth looking at: near him, or on the move a little further off.
  function find(dogs,x,y,heading){
    let best=Infinity,turn=null;
    for(let i=0;i<(dogs?.length||0);i++){
      const d=dogs[i];if(!d)continue;
      const dx=d.x-x,dy=d.y-y,far=Math.hypot(dx,dy),moving=d.speed>5;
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
      if(!kind||still||!(life.weight>0)||!Number.isFinite(life.t)){scene=null;cycle=-1;zero();return out;}
      const t=life.t;
      const back=life.remoteReturn==null?1:1-ease(life.remoteReturn/.6);
      if(scene!==life.id){
        scene=life.id;cycle=-1;broke=life.pause?1:0;settled=life.companion?0:1;last=t;
        if(scene==='tv')tvSittings++;
        if(scene==='music')musicSittings++;
      }
      seatedPose(life.id,t,out);
      if(life.id==='tv'||life.id==='music'){
        // Folded hands cross in the air on this lap; each hand has its own thigh.
        out.restChoice=(life.id==='tv'?tvSittings:musicSittings)%2?1:3;
        seatedRest(t,out.rests,out.restChoice);
      }
      // A dog on his lap needs level thighs: he sits square while she is there.
      const dt=Math.max(0,Math.min(.1,t-last));last=t;
      // A break from the desk: let go of the posture, not drop it in one frame.
      broke=Math.max(0,Math.min(1,broke+(life.pause?dt:-dt)/.8));
      const g=ease(life.weight)*back*(1-ease(broke));
      settled=Math.max(0,Math.min(1,settled+(life.companion?-dt:dt)/1.2));
      posture(life.id,t,base);
      const b=ease(settled);
      for(let i=0;i<3;i++)out.spine[i]=base.spine[i]*b*g;
      out.hip+=base.hip*b;out.leanZ+=base.leanZ*b;
      for(let i=0;i<2;i++){
        // One reason to move the feet at a time.
        if(base.moving)out.footF[i]=out.footS[i]=out.footLift[i]=0;
        const own=ease(settled*2-i);
        out.footF[i]+=base.footF[i]*own;out.footS[i]+=base.footS[i]*own;
        out.footLift[i]=Math.max(out.footLift[i],base.footLift[i]*own)+(settled>0&&settled<1&&life.companion?2.2*Math.sin(Math.PI*own):0);
      }
      out.on=true;out.hip*=g;out.leanX*=g;out.leanZ*=g;out.twist*=g;out.handK*=g;
      for(let i=0;i<2;i++){
        // Back to where he stands up from, off the floor while it goes, and never both at once:
        // with no shoe on the floor the grounding pass takes him for floating and presses him down.
        const mine=ease(g*2-i),off=Math.min(1,Math.hypot(out.footF[i],out.footS[i])/2);
        out.footLift[i]=out.footLift[i]*mine+2.2*off*Math.sin(Math.PI*mine);
        out.footF[i]*=mine;out.footS[i]*=mine;
      }
      glance(life.id,t,0,head);glance(life.id,t,EYE_LEAD,eyes);
      if(!head.k&&!eyes.k)cycle=-1;
      else if(cycle!==eyes.n){
        cycle=eyes.n;target=find(dogs,x,y,heading);
      }
      const to=cycle<0||life.companion||life.pause||life.readerGlance?null:target;
      out.look=to==null?0:head.k*g;
      out.yaw=to??0;
      out.eyeYaw=to==null||!(eyes.k>0)?null:to*(eyes.k-.7*head.k)*g;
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
