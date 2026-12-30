import {BALL_RADIUS} from './dog_jaw.js';
import {expressive} from './motion_dynamics.js';
import {createArmReach} from './avatar_rig.js';

// Plan coordinates in cm. Keep the normal-view actor on the same nav mesh as FPV.
// How far he is turned to the dogs for the squeeze. It lasts into the throw and eases off with the
// follow-through: dropped at the release, it threw his hand 12 cm in one frame.
export function squeezeTurn(play){
  const phase=play?.phase,t=phase==='throw'?1-Math.min(1,(play.age||0)/.5):phase==='tease'||phase==='ready'?1:0;
  return Math.min(1,Math.max(0,play?.weight||0))*t*t*(3-2*t);
}

export function advanceOwner(p,path,dt,focus){
  const q=path[0]||focus;
  if(!q)return 0;
  const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy);
  if(d<.01){path.shift();return 0;}
  const a=Math.atan2(dx,-dy)-p.yaw;
  p.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*(1-Math.exp(-10*dt));
  if(!path.length)return 0;
  const step=Math.min(d,106*dt);
  p.x+=dx*step/d;p.y+=dy*step/d;
  if(step>=d)path.shift();
  return step;
}

const clamp01=t=>Math.max(0,Math.min(1,t));
const ramp=t=>{t=clamp01(t);return t*t*(3-2*t);};

// Palm-bone points (Palm space: +Y to the fingertips, -Z out of the palm face).
export const PALM_FACE=[0,.2,-.075];
const FINGER_PINCH=[0,.36,-.03],BALL_GRIP=[0,.24,0];
// dog_play.js holds the ball radius plus 1.2 units above BALL_GRIP.
const BALL_ABOVE=BALL_RADIUS+1.2;
// The stroke path already runs a little over the skin (pet_stroke.js): the palm lies in the fur.
export function petHandSurface(point, normal) {
  return point.addScaledVector(normal, .2);
}

/**
 * Contact poses on the avatar skeleton, overlaid on the animated clip and restored
 * before the next mixer step (also when play is cancelled).
 *
 * play (from dog_play.js): {phase, age, weight, bend, target} - the right hand beckons,
 *   throws underarm, takes the ball from the dog's mouth (target = fetch socket) or
 *   strokes the dog's head (target = top of the head). `bend` (0..1) is the crouch
 *   envelope; how deep the owner actually goes follows the target height.
 * play.reaches (journey leash clip): [{side:'L'|'R', target, weight, style:'clip'}].
 * All targets are world points; the hand never goes below 2.5 cm above the owner's floor.
 */
export function createPlayPose(T,root,parts,legs=null){
  const arms=createArmReach({THREE:T,root,parts});
  const palm=parts.palmR,body=parts.thighR.parent;
  const restBody=new T.Vector3();let moved=false,calib=null;
  const spread=new T.Quaternion(),right=new T.Vector3(),up=new T.Vector3(0,1,0),forward=new T.Vector3(),q=new T.Quaternion(),rootQ=new T.Quaternion();
  const ta=new T.Vector3(),tb=new T.Vector3(),tc=new T.Vector3(),correction=new T.Vector3(),m=new T.Matrix4();
  const bx=new T.Vector3(),by=new T.Vector3(),bz=new T.Vector3(),tr=new T.Vector3();
  const restContact=new T.Vector3(0,.08,-.12), restPad=new T.Vector3(0,.24,-.06);
  const contacts={face:new T.Vector3(...PALM_FACE),pinch:new T.Vector3(...FINGER_PINCH),ball:new T.Vector3(...BALL_GRIP)};
  // At most one request per hand; reused every frame.
  const slots=[0,1].map(()=>({goal:new T.Vector3(),hand:new T.Quaternion(),side:'R',weight:0,contact:null,oriented:false,grip:0,rest:false,out:0}));
  const throwStep=[[0,0],[0,0]];
  const handLast=new T.Vector3(),handNow=new T.Vector3(),handAim=new T.Vector3();
  const handTurn=new T.Quaternion(),handLimit={weight:1,hand:handTurn,contact:null,shoulderFollow:false};
  const freeLast=new T.Vector3();
  let freeSeen=false,freeRelease=false;
  let handTracked=false;
  const thighResult=new T.Quaternion(),chairPole=new T.Vector3(),carryPole=new T.Vector3();
  const thighBases={L:Array.from({length:3},()=>new T.Quaternion()),R:Array.from({length:3},()=>new T.Quaternion())};
  function resetThigh(limb,base){
    limb.arm.quaternion.copy(base[0]);
    limb.fore.quaternion.copy(base[1]);
    limb.palm.quaternion.copy(base[2]);
    if(giving||fastNeutral)limb.arm.updateWorldMatrix(true,false);
    else root.updateMatrixWorld(true);
  }
  let count=0,playingTease=false,ballPose=false,sillRig;
  const playHeadQ=new T.Quaternion(),shownHeadQ=new T.Quaternion(),aimHeadQ=new T.Quaternion();
  const headDeltaQ=new T.Quaternion(),headBasis=new T.Matrix4();
  const chestQ=new T.Quaternion(),relativeHead=new T.Quaternion(),relativeGoal=new T.Quaternion();
  let relativeSeen=false;
  const headX=new T.Vector3(),headY=new T.Vector3(),headZ=new T.Vector3(),headGoal=new T.Vector3(),headFlight=new T.Vector3();
  let headPhase='',headAge=0,headDt=1/60,headSeen=false,headRelease=0,squeezeYaw=0,lastChestYaw=NaN;
  const wrapHead=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // The head is restored with the rest of the pose each frame. Keep the
  // displayed world orientation separately while the throw takes over.
  function playHead(play,frameDt=1/60){
    frameTime=frameDt;
    const phase=play?.phase;
    if(!head)return;
    if(play?.swing!=null||(!play?.gazeTarget&&phase!=='tease'&&phase!=='ready'&&phase!=='throw')){
      relativeSeen=false;
      head.getWorldQuaternion(aimHeadQ);
      if(headPhase){
        const angle=playHeadQ.angleTo(aimHeadQ),k=angle?Math.min(1,(play?.sill?1.6:Math.PI)*frameDt/angle):1;
        shownHeadQ.copy(playHeadQ).slerp(aimHeadQ,k);
        head.getWorldQuaternion(headDeltaQ).invert().premultiply(shownHeadQ);
        arms.turn(head,headDeltaQ);playHeadQ.copy(shownHeadQ);
        headRelease+=frameDt;
        if(k<1)headRelease=0;
        if(headRelease>=1){headPhase='';headRelease=0;}
      }else playHeadQ.copy(aimHeadQ);
      headSeen=true;lastChestYaw=NaN;return;
    }
    const dt=frameDt;
    headAge=play.age;headPhase=phase||'gaze';headRelease=0;
    if(!headSeen){
      head.getWorldQuaternion(playHeadQ);headSeen=true;
    }
    // Follow the flight along the facing direction, then the running dog.
    palm.getWorldPosition(headGoal);
    headGoal.y+=BALL_ABOVE;
    if(phase==='tease'&&play.target)headGoal.lerp(play.target,ramp(play.age/.35));
    if(phase==='ready'&&play.target)headGoal.lerp(play.target,ramp(play.age/.45));
    if(phase==='throw'){
      const t=clamp01(play.age/.94);
      root.getWorldPosition(headFlight).addScaledVector(forward,20+120*(1-(1-t)**1.45));
      headFlight.y+=BALL_ABOVE+Math.max(0,38*(1-t/.62)+19*Math.sin(Math.PI*Math.min(1,t/.62)));
      headGoal.lerp(headFlight,ramp((play.age-.04)/.14));
      if(play.target)headGoal.lerp(play.target,ramp((play.age-.43)/.12));
    }
    if(play.gazeTarget)headGoal.copy(play.gazeTarget);
    headZ.copy(headGoal).sub(head.getWorldPosition(headY)).normalize();
    if(play.ballReturning){
      headX.set(0,0,1).applyQuaternion(head.getWorldQuaternion(aimHeadQ));
      headZ.lerp(headX,1-play.weight).normalize();
    }
    // Limit the look direction relative to the shoulders.
    parts.armR.getWorldPosition(headX).sub(parts.armL.getWorldPosition(headY));
    const chestYaw=Math.atan2(headX.z,-headX.x);
    lastChestYaw=chestYaw;
    const bodyYaw=Math.atan2(forward.x,forward.z);
    const bodyGoal=bodyYaw+Math.max(-65*Math.PI/180,Math.min(65*Math.PI/180,
      wrapHead(Math.atan2(headZ.x,headZ.z)-bodyYaw)));
    const goalYaw=chestYaw+Math.max(-65*Math.PI/180,Math.min(65*Math.PI/180,
      wrapHead(bodyGoal-chestYaw)));
    headX.set(0,0,1).applyQuaternion(playHeadQ);
    const oldYaw=Math.atan2(headX.x,headX.z);
    const rate=(phase==='tease'||phase==='ready'?150:play.sill?90:180)*Math.PI/180;
    let yaw=oldYaw+Math.max(-rate*dt,Math.min(rate*dt,wrapHead(goalYaw-oldYaw)));
    yaw=chestYaw+Math.max(-65*Math.PI/180,Math.min(65*Math.PI/180,wrapHead(yaw-chestYaw)));
    const oldPitch=Math.asin(Math.max(-1,Math.min(1,headX.y)));
    const down=phase==='tease'?25*Math.PI/180:30*Math.PI/180;
    const goalPitch=Math.asin(Math.max(-Math.sin(down),Math.min(.8,headZ.y)));
    const pitch=oldPitch+Math.max(-rate*dt,Math.min(rate*dt,goalPitch-oldPitch));
    headZ.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    headX.crossVectors(up,headZ).normalize();
    headY.crossVectors(headZ,headX).normalize();
    aimHeadQ.setFromRotationMatrix(headBasis.makeBasis(headX,headY,headZ));
    shownHeadQ.copy(aimHeadQ);
    const turnAngle=playHeadQ.angleTo(shownHeadQ);
    if(turnAngle>rate*dt)shownHeadQ.copy(playHeadQ).slerp(aimHeadQ,rate*dt/turnAngle);
    parts.torso.getWorldQuaternion(chestQ);
    if(play.gazeTarget&&phase==='tease'){
      if(!relativeSeen)relativeHead.copy(playHeadQ).premultiply(headDeltaQ.copy(chestQ).invert());
      relativeGoal.copy(shownHeadQ).premultiply(headDeltaQ.copy(chestQ).invert());
      const angle=relativeHead.angleTo(relativeGoal);
      relativeHead.slerp(relativeGoal,angle?Math.min(1,(186*Math.PI/180)*dt/angle):1);
      shownHeadQ.copy(relativeHead).premultiply(chestQ);
    }else relativeHead.copy(shownHeadQ).premultiply(headDeltaQ.copy(chestQ).invert());
    relativeSeen=true;
    // Compute the correction against the current posed head.
    head.getWorldQuaternion(headDeltaQ).invert().premultiply(shownHeadQ);
    arms.turn(head,headDeltaQ);
    playHeadQ.copy(shownHeadQ);
  }
  const unrolled=new Map();
  for(const b of [parts.foreL,parts.palmL])if(b)unrolled.set(b,b.quaternion.clone());
  // How far `bone` is rolled about its own length from the rest pose, about `centre`.
  function roll(bone,end,centre){
    q.copy(unrolled.get(bone)).invert().premultiply(bone.quaternion);
    tr.copy(end.position).normalize();
    if(end!==bone)tr.applyQuaternion(bone.quaternion); else tr.copy(bone.position).normalize();
    const a=2*Math.atan2(q.x*tr.x+q.y*tr.y+q.z*tr.z,q.w)-centre;
    return Math.atan2(Math.sin(a),Math.cos(a))+centre;
  }
  // A palm laid flat on his thigh must not wring the forearm like a cloth. The elbow and the upper
  // arm (under the sleeve) take the roll; the hand, the wrist and the elbow stay where they are.
  function unwring(limb,weight){
    const {arm,fore,palm}=limb,keepAt=Math.PI/6,over=a=>a-Math.max(-keepAt,Math.min(keepAt,a));
    const about=(bone,end,a,child)=>{
      if(!a)return;
      at(end,ta).sub(at(bone,tc)).normalize();
      arms.turn(bone,spread.setFromAxisAngle(ta,a));
      arms.turn(child,spread.invert());
    };
    about(fore,palm,over(roll(palm,palm,Math.PI/2))*weight,palm);
    about(arm,fore,over(roll(fore,palm,0))*weight,fore);
  }
  const at=(b,v)=>b.getWorldPosition(v);
  // Neck and head for the window lean (optional: older rigs just bend the trunk).
  let neck=null,head=null;
  parts.torso?.traverse(n=>{if(!n.isBone)return;if(!neck&&/^neck/i.test(n.name))neck=n;if(!head&&/^head$/i.test(n.name))head=n;});
  function restore(){
    arms.restore();
    if(moved){body.position.copy(restBody);body.updateMatrixWorld(true);moved=false;}
  }
  const pitch=(bone,a)=>{if(bone&&a)arms.turn(bone,q.setFromAxisAngle(right,a));};
  // Squat with both shoes planted (this GLB has independent foot controls): lower Body
  // by the ankle displacement the bent legs cause, then lean the trunk forward.
  function crouch(bend,lean=0,kneel=true,side=0,upright=false,shift=0){
    if(bend>0&&kneel&&legs?.kneel){
      // Lower the catching-side knee for a low pass so the ball clears it.
      // Other interactions keep their established left-knee stance.
      legs.kneel(bend,side,shift);
      pitch(parts.abdomen,-(upright?.17:expressive?.25:.42)*bend-lean);
      pitch(parts.torso,upright?0:-.08*bend);
      // His back rounds a little as he reaches down to take or clip something; the arms are solved after.
      // Not while petting (the elbow flips) nor on the low catch in the park (the hand must meet the ball).
      if(!upright&&!lean)legs.spine?.set(.3*bend);
      return;
    }
    if(bend>0){
      if(!moved){restBody.copy(body.position);moved=true;}
      correction.set(0,0,0);
      for(const side of ['L','R']){
        const shin=parts['shin'+side];
        at(parts['foot'+side],ta);
        tb.copy(ta);shin.worldToLocal(tb);
        pitch(parts['thigh'+side],.88*bend);
        pitch(shin,-1.79*bend);
        shin.localToWorld(tb);
        correction.addScaledVector(ta.sub(tb),.5);
      }
      at(body,ta).add(correction);
      body.position.copy(body.parent.worldToLocal(ta));
      body.updateMatrixWorld(true);
    }
    pitch(parts.abdomen,-.74*bend-lean);
    pitch(parts.torso,-.18*bend);
  }
  const height=b=>root.worldToLocal(at(b,ta)).y;
  // Shoulder height standing and fully crouched, and the arm length, all in root units.
  function calibrate(){
    if(calib)return calib;
    const y0=height(parts.armR);
    const len=(at(parts.armR,ta).distanceTo(at(parts.foreR,tb))+tb.distanceTo(at(palm,tc)))/(root.getWorldScale(bx).x||1);
    crouch(1,0,false);const y1=height(parts.armR);restore();
    return calib={y0,y1,len};
  }
  // World quaternion for a palm whose fingers point along `fingers` and whose face looks along `face`.
  function handFrame(out,fingers,face){
    by.copy(fingers).normalize();
    bz.copy(face).addScaledVector(by,-face.dot(by)).normalize().negate();
    bx.crossVectors(by,bz);
    return out.setFromRotationMatrix(m.makeBasis(bx,by,bz));
  }
  function request(side,goal,weight){
    const s=slots[count++];
    s.side=side;s.goal.copy(goal);s.limit=0;s.weight=weight;s.contact=null;s.oriented=false;s.grip=0;s.rest=false;s.thigh=false;s.surface=false;s.give=false;s.idle=false;s.supportWrist=false;s.carry=false;s.out=0;
    return s;
  }
  // Fingers towards a target, flattened and tilted down by `tilt` radians.
  function toward(out,target,tilt){
    out.copy(target).sub(root.getWorldPosition(tr));out.y=0;
    if(out.lengthSq()<1e-6)out.copy(forward);
    out.normalize().multiplyScalar(Math.cos(tilt));out.y=-Math.sin(tilt);
    return out;
  }
  // Lean out over a window sill: the trunk bends at the waist, feet stay planted (the legs
  // are untouched), the head tips further down to look below the sill.
  function leanOut(k){
    const duck=Math.sqrt(k); // the head tips down first, then the trunk follows
    pitch(parts.abdomen,-.5*k);pitch(parts.torso,-.42*k);
    pitch(neck,-.16*duck);pitch(head,-.32*duck);
  }
  function floor(goal){
    root.worldToLocal(goal);goal.y=Math.max(goal.y,2.5);root.localToWorld(goal);
  }
  function dogPlay(play){
    const {phase,age,target}=play,bend=play.bend||0;
    // Underarm throw, beckon, or the dog's head / mouth.
    const local=tc.set(24,109+12*Math.sin(age*9),-40);
    if(phase==='tease'||phase==='lift'){local.set(14,125,-25);}
    if((phase==='ready'||phase==='throw')&&play.swing==null){
      // Wind beside the hip, accelerate through release, then carry the arm
      // onward while the fingers open.
      if(phase==='ready'){
        const wind=ramp(age/.50),t=clamp01((age-.83)/.47);
        local.lerpVectors(ta.set(14,125,-25),tb.set(23,82,20),wind);
        local.lerp(tb.set(23,113,-51),t*t*(1.6-.6*t));
      }else{
        // The hand slows as the ball leaves it, so that it does not run past it.
        local.set(23,113,-51).addScaledVector(tb.set(-1,5,-9.5),1-Math.exp(-age/.045));
      }
    }else if(phase==='ready'||phase==='throw'){
      const t=play.swing??(phase==='ready'?Math.max(0,(age-.83)/.47):1);
      const side=play.aim??0;
      local.set(23+side*24*t,84+39*t-(expressive?7*Math.sin(Math.PI*t):0),22-(76-9*side*side)*t);
      // The beckoning hand travels back to the swing; it used to be there in one frame.
      if(phase==='ready'&&play.swing==null&&age<.83){
        const k=ramp(age/.83);
        // Draw the hand around his right side to the backswing without crossing his torso.
        local.lerpVectors(ta.set(14,125,-25),tb.copy(local),k);
        local.x+=32*Math.sin(Math.PI*k);
      }
    }
    if(play.underhand){
      const lift=ramp((age-.98)/.68);
      local.set(23,82+18*lift,-18-16*lift);
    }
    const petting=phase==='pet'&&target;
    let weight=play.weight;
    if(phase==='throw'&&play.swing==null)weight=play.ballReturning?play.weight:ramp((.57-age)/.45);
    if(petting){
      // Its own envelope: the hand follows him down and leaves her before he stands.
      const hand=play.hand??play.weight,wave=play.wave||0;
      weight=Math.max(hand,wave);
      if(wave>hand)local.set(24,109+12*Math.sin((play.waveAge||0)*9),-40);
    }
    // Start the offer near the hanging hand, before travelling to the muzzle.
    if(phase==='give')local.set(24,82,-22);
    const goal=root.localToWorld(local);
    if(petting){
      const hand=play.hand??bend,wave=play.wave||0;
      // Not beckoning: the reach weight alone brings the hand in, straight from where it hangs.
      if(wave>hand)goal.lerp(target,hand/weight);else goal.copy(target);
    }else if(target&&bend){
      ta.copy(target);
      if(phase==='give'||phase==='lift')ta.y-=BALL_ABOVE;
      goal.lerp(ta,bend);
      if(expressive){
        const arc=4*bend*(1-bend);
        goal.y+=arc*(phase==='give'?5:8);
        goal.addScaledVector(right,arc*4);
      }
    }
    floor(goal);
    const s=request('R',goal,weight);
    if((phase==='ready'||phase==='throw')&&play.swing==null){
      // The other arm opens opposite the throwing arm.
      const back=phase==='ready'?ramp((age-.75)/.55):1-ramp((age-.12)/.43);
      const balance=root.localToWorld(tc.set(-24-2*back,73,-10+(phase==='throw'?23:8)*back));
      const free=request('L',balance,(phase==='ready'?ramp(age/.15):ramp((.57-age)/.45))*(play.ballReturning?play.weight:1));
      ta.copy(forward).addScaledVector(up,-.5);
      handFrame(free.hand,ta,tc.copy(right).negate());
      free.oriented=true;free.contact=contacts.face;free.out=.3;free.grip=.12;
    }
    if(phase==='pet'&&target){
      // Palm on the coat: facing into her wherever the stroke is, fingers carrying on from the
      // forearm and curled a little over her.
      if(play.normal){
        petHandSurface(s.goal, play.normal);coatAt.copy(target);coatUp.copy(play.normal);
        tb.copy(play.normal).negate();
        at(parts.armR,tc);ta.copy(target).sub(tc);ta.addScaledVector(tb,-ta.dot(tb));
        if(ta.lengthSq()<1)toward(ta,target,.35);
        // Down her cheek and neck the hand closes more, to lie round the curve.
        handFrame(s.hand,ta.normalize(),tb);
        s.grip=0;
      }else{ s.goal.y+=2.75; handFrame(s.hand,toward(ta,target,-.58),tb.set(0,-1,0));s.grip=.1; }
      s.contact=contacts.face;s.oriented=true;
      if(legs?.thighTop&&count<slots.length&&!play.reaches?.length){
        // The free hand rests on the knee-down thigh (goal is set from the legs once they are posed).
        const r=request('L',ta.set(0,0,0),play.knelt?Math.min(1,(play.bend||0)*2):Math.min(play.weight,play.bend||0));
        tb.copy(forward).addScaledVector(right,-.55);tb.y=.55;
        handFrame(r.hand,tb,tc.copy(right).multiplyScalar(-.35).addScaledVector(up,-1));
        r.contact=contacts.face;r.oriented=true;r.grip=play.knelt?.18:sink>2?.2:sink?.3:.05;r.rest=true;r.out=.25;
      }
    }else if((phase==='give'||phase==='lift')&&target){
      // Palm up under the ball as it leaves the dog's mouth; the fingers close round it.
      handFrame(s.hand,toward(ta,target,legs?.thighTop?.95:.15),up);
      s.contact=contacts.ball;s.oriented=true;s.out=legs?.thighTop?.65:0;s.give=!!legs?.thighTop;
      if(phase==='lift'){
        ta.copy(forward);ta.y=-.15;
        handFrame(q,ta,tb.copy(up).addScaledVector(forward,.35));
        s.hand.slerp(q,1-bend);
      }
      if(legs?.thighTop&&count<slots.length&&!play.reaches?.length){
        // Support the free arm on the raised thigh during the hand-off, and keep it there if he
        // stays down to stroke her (`rest`): let down and snatched back, it flew.
        const r=request('L',ta.set(0,0,0),Math.min(play.rest??play.weight,play.bend||0));
        tb.copy(forward).addScaledVector(right,-.25).addScaledVector(up,-.7);
        handFrame(r.hand,tb,tc.copy(right).multiplyScalar(.8).addScaledVector(up,-.6));
        r.contact=null;r.oriented=true;r.grip=.05;r.rest=true;r.out=.25;
      }
      s.grip=phase==='lift'?.85:play.underhand?.85*ramp((age-.56)/.26)*ramp((2.08-age)/.35)
        :.85*ramp((age-.32)/.26)*ramp((1.15-age)/.4);
    }else if(phase==='tease'||phase==='ready'||phase==='throw'){
      // Underarm: palm up and a little forward, fingers wrapped round the ball until release.
      ta.copy(forward);ta.y=-.15;
      handFrame(s.hand,ta,tb.copy(up).addScaledVector(forward,.35));
      s.oriented=true;
      s.grip=phase==='tease'?.58+.38*(play.squeeze||0):phase==='ready'?.85:.85*ramp(1-age/.12);
    }
  }
  let giving=false;
  let chairMode=false,fastNeutral=false,rising=false;
  let stoopShown=0,frameTime=1/60;
  // The weight on his front foot: it comes and goes per second, also when the game is gone at once.
  function leanInto(play){
    let want=0;
    if(play&&(play.phase==='ready'||play.phase==='throw')&&play.swing==null&&!play.reaches?.length){
      const age=play.age;
      want=(play.phase==='ready'?ramp((age-.75)/.55):1-ramp((age-.12)/.43))*(play.ballReturning?play.weight:1);
    }
    stoopShown=Math.max(want,stoopShown-4*frameTime);
    if(stoopShown>0&&legs?.stoop)legs.stoop(1.5*stoopShown,throwStep,8*stoopShown,true);
  }
  function apply(play,mode='activity',neutral=false){
    if(play?.phase===headPhase&&play.age>headAge)headDt=Math.min(.1,play.age-headAge);
    else if(play?.phase===headPhase&&play.age<headAge)headDt=1/60;
    // The game can stroke without requesting a kneel even when the rig's
    // crouch solver has a supporting knee. Keep that free palm above the cloth.
    unkneltPet=play?.phase==='pet' && play.knelt===false;
    kneltPet=play?.phase==='pet' && play.knelt===true;
    petRestAge=play?.age??0;
    chairMode=mode==='chair'||mode==='rising';
    rising=mode==='rising';
    fastNeutral=neutral;
    if(!play){if(mode==='activity')leanInto(null);else stoopShown=0;return;}
    if(!palm||!parts.armR||!parts.foreR)return;
    count=0;playingTease=play.phase==='tease';
    ballPose=play.swing==null&&(play.phase==='tease'||play.phase==='ready'||play.phase==='throw');
    giving=play.phase==='give';
    if(giving||fastNeutral){
      root.updateWorldMatrix(true,false);
      for(const side of ['L','R']){
        parts['thigh'+side].updateWorldMatrix(true,false);
        parts['shin'+side].updateWorldMatrix(true,false);
      }
    }else root.updateMatrixWorld(true);
    root.getWorldQuaternion(rootQ);
    right.set(1,0,0).applyQuaternion(rootQ);
    forward.set(0,0,-1).applyQuaternion(rootQ);
    // At the sill alone (window_sill.js), else leaning out.
    if(play.sill)play.sill.pose(sillRig??={arms,parts,neck,pitch,crouch,handFrame,right,forward,up},Math.min(1,play.lean));
    else if(play.lean>0)leanOut(Math.min(1,play.lean));
    // Turn the chest towards the lead dog. The head follows the gaze while
    // the neck keeps its downward glance brief at the first squeeze.
    const k=squeezeTurn(play);
    if(k>0){
      let bearing=0;
      if(play.target){
        ta.copy(play.target).sub(root.getWorldPosition(tb));ta.y=0;
        bearing=Math.atan2(ta.dot(right),ta.dot(forward));
      }
      const limit=Math.PI*25/180;
      const want=(play.swing!=null?limit*(1-2*ramp((-bearing-.15)/.6)):
        Math.sign(bearing||1)*Math.max(Math.PI/9,Math.min(limit,Math.abs(bearing))))*k;
      const step=Math.PI/2*headDt;
      squeezeYaw+=Math.max(-step,Math.min(step,want-squeezeYaw));
      if(!ballPose)arms.turn(parts.torso,q.setFromAxisAngle(up,-squeezeYaw));
      if(play.swing!=null){
        let gaze=Math.max(-Math.PI/3,Math.min(Math.PI/3,bearing))*k-squeezeYaw;
        if(head){
          ta.set(0,0,1).applyQuaternion(head.getWorldQuaternion(q));
          gaze=(Math.max(-Math.PI/3,Math.min(Math.PI/3,bearing))-Math.atan2(ta.dot(right),ta.dot(forward)))*k;
        }
        if(neck)arms.turn(neck,q.setFromAxisAngle(up,-gaze*.55));
        if(head)arms.turn(head,q.setFromAxisAngle(up,-gaze*.45));
        pitch(neck,-.08*k);pitch(head,-.04*k);
      }
    }else squeezeYaw=0;
    if(ballPose&&k>0){
      parts.armR.getWorldPosition(ta).sub(parts.armL.getWorldPosition(tb));
      const chest=Math.atan2(ta.z,-ta.x),front=Math.atan2(forward.x,forward.z);
      const fix=wrapHead(front-squeezeYaw-chest)*clamp01(play.weight);
      if(fix)arms.turn(parts.torso,q.setFromAxisAngle(up,fix));
    }
    // The general gaze can also turn the ribs. Keep that contribution
    // continuous so the neck can stay within its range without snapping.
    if(ballPose&&Number.isFinite(lastChestYaw)){
      parts.armR.getWorldPosition(ta).sub(parts.armL.getWorldPosition(tb));
      const chest=Math.atan2(ta.z,-ta.x),step=120*Math.PI/180*headDt;
      const delta=wrapHead(chest-lastChestYaw);
      const fix=Math.max(-step,Math.min(step,delta))-delta;
      if(fix)arms.turn(parts.torso,q.setFromAxisAngle(up,fix));
    }
    leanInto(play);
    playPhasePet=play.phase==='pet'&&!play.normal;
    stroking=play.phase==='pet'&&!!play.normal;sink=!stroking||play.knelt===undefined?0:play.knelt?1.4:2.4;
    // Down since the ball, the free hand lies on his thigh wherever the other strokes.
    petSupport=stroking?(play.knelt!=null?1:1-ramp((play.normal.y-.55)/.4)):0;
    settled=stroking?ramp((play.age??1)/.6):1;
    if(play.phase)dogPlay(play);
    for(const r of play.reaches||[]){
      if(count>=slots.length||!r?.target||!(r.weight>0))continue;
      ta.copy(r.target);floor(ta);
      const s=request(r.side==='L'?'L':'R',ta,r.weight);
      s.idle=!!r.idle;                       // a hand only resting: it does not bend the body
      if(play.carrying&&(r.style==='carry'||r.style==='rest')){
        tb.copy(forward).multiplyScalar(.72).addScaledVector(right,r.side==='L'?.7:-.7);
        handFrame(s.hand,tb,up);
        if(r.side==='L'){
          tb.copy(forward);tb.y=-.12;
          handFrame(restQ,tb,tc.set(0,-1,0));
          s.hand.slerp(restQ,1-arms.carryBlend);
        }
        const lift=Math.min(1,Math.max(0,(s.goal.y-15)/20));
        s.goal.addScaledVector(forward,(2.7*(1-(play.bend||0))+(5.7+8.5*Math.min(1,(play.bend||0)*4))*lift*lift*(3-2*lift))*r.weight*arms.carryBlend);
        s.contact=contacts.face;s.oriented=true;s.grip=.45;s.out=.3;s.carry=true;
      }else if(r.style==='pinch'){
        // The fingertips meet a thin edge while the palm stays above it.
        s.hand.copy(r.hand);
        s.contact=r.contact??contacts.pinch;s.oriented=true;s.grip=.5*r.weight*(r.grip??1);
      }else if(r.style==='grip'){
        // Window pull: palm faces the handle, fingers up, closing round it.
        handFrame(s.hand,tb.copy(up).addScaledVector(forward,.2),forward);
        s.contact=contacts.ball;s.oriented=true;s.grip=.9*(r.grip??1);
      }else if(chairMode&&r.style==='rest'&&r.thigh&&r.legacySeat&&r.surfaceEligible&&legs?.thighTop){
        s.goal.addScaledVector(right,r.side==='L'?-1.1:.6);
        s.goal.y+=2.2;
        s.goal.addScaledVector(right,r.side==='L'?4:-4);
        legs.thighTop(r.side==='L'?0:1,tb,0,1);
        legs.thighTop(r.side==='L'?0:1,tc,0,.65);
        handFrame(s.hand,tb.sub(tc).normalize(),tc.set(0,-1,0));
        s.contact=contacts.face;s.oriented=true;s.grip=0;s.limit=Math.PI;s.out=0;s.thigh=true;s.surface=true;
      }else if(chairMode&&r.style==='rest'&&r.thigh&&r.legacySeat){
        s.limit=r.wrist||0;
        tb.copy(forward);tb.y=-.12;
        handFrame(s.hand,tb,tc.set(0,-1,0));
        s.contact=contacts.face;s.oriented=true;s.grip=.15;
      }else if(chairMode&&r.neutral&&r.style==='rest'&&r.thigh&&!r.legacySeat&&r.surfaceEligible&&legs?.thighTop){
        s.goal.y+=r.side==='L'?.15:-1.2;
        s.goal.addScaledVector(right,r.side==='L'?-1.1:.6);
        const clearance=Math.sin(Math.PI*r.weight);
        s.goal.addScaledVector(right,(r.side==='L'?-20:20)*clearance);
        s.goal.y+=10*clearance;
        legs.thighTop(r.side==='L'?0:1,tb,0,1);
        legs.thighTop(r.side==='L'?0:1,tc,0,.65);
        handFrame(s.hand,tb.sub(tc).normalize(),tc.set(0,-1,0));
        s.contact=contacts.face;s.oriented=true;s.grip=0;s.limit=Math.PI;s.out=0;s.thigh=true;s.surface=true;
        // Swivel the elbow around the shoulder–wrist line to align the
        // forearm with the supported palm. Keep the pad fixed on the thigh.
        s.supportWrist=1-(r.armRest||0);
        // The two forearms approach their thighs at different angles.
        // Tilt about the palm's lateral axis while keeping its pad target.
        const tilt=(r.side==='L'?13:23.25)*Math.PI/180;
        s.hand.multiply(q.setFromAxisAngle(tc.set(1,0,0),-tilt*s.supportWrist*r.weight**3));
        s.goal.y+= (r.side==='R'?.34:0)*s.supportWrist*r.weight**3;
        s.goal.y+= 6*clearance*s.supportWrist;
      }else if(r.style==='rest'&&r.thigh&&!r.legacySeat&&legs?.thighTop){
        if(chairMode){
          s.goal.addScaledVector(right,r.side==='L'?-1.1:.6);
          if(rising){
            const clearance=Math.sin(Math.PI*r.weight);
            s.goal.addScaledVector(right,(r.side==='L'?-20:20)*clearance);
            s.goal.y+=10*clearance;
          }
        }
        else{
          s.goal.addScaledVector(right,r.side==='L'?-6:6);
          s.goal.y+=2;
        }
        tb.copy(forward);tb.y=.22+1.58*r.weight**8;
        handFrame(s.hand,tb,tc.set(0,-1,0));
        s.contact=contacts.face;s.oriented=true;s.grip=0;s.limit=r.wrist||.5;s.out=0;s.thigh=true;
      }else if(r.style==='rest'){
        // Palm flat on a ledge (window sill) or his own thigh, fingers forward.
        s.limit=r.wrist||0;
        tb.copy(forward);tb.y=-.12;
        handFrame(s.hand,tb,tc.set(0,-1,0));
        s.contact=contacts.face;s.oriented=true;s.grip=.15;
      }else if(r.style==='cup'){
        // Palm up under a lifted paw, fingers curled a little round it.
        tb.copy(forward);tb.y=-.1;
        handFrame(s.hand,tb,up);
        s.contact=contacts.face;s.oriented=true;s.grip=.35;
      }else{
        // Leash clip: fingertips pinch the harness buckle, palm down, fingers towards the dog.
        handFrame(s.hand,toward(tb.copy(r.target),r.target,.75),tc.set(0,-1,0));
        s.contact=contacts.pinch;s.oriented=true;s.grip=.5*r.weight;
      }
    }
    const bend=play.bend||0;
    if(bend>0&&(count||play.carrying)){
      // Crouch only as deep as the lowest target needs.
      const c=calibrate();
      let low=count?Infinity:0;
      for(let i=0;i<count;i++)if(!slots[i].rest&&!slots[i].idle)low=Math.min(low,root.worldToLocal(ta.copy(slots[i].goal)).y);
      // A ball returned at nose height needs a continuous knee bend.
      // Measuring the moving wrist instead delays the descent half a beat.
      if(play.rise&&play.riseTarget)low=root.worldToLocal(ta.copy(play.riseTarget)).y;
      if(play.underhand&&play.target)low=root.worldToLocal(ta.copy(play.target)).y-BALL_ABOVE;
      // Petting he goes down with hips and knees and keeps his back, so the shoulder drops further.
      // So he does for a ball brought back to him: bent from the waist he lay flat in the air (owner 12/24).
      const petting=play.phase==='pet'||(play.phase==='give'||play.phase==='lift')&&!play.underhand;
      const upright=petting||!!play.carrying||!!play.upright;
      const depth=Math.max(.2,Math.min(1,(c.y0-(low+(upright?.55:.72)*c.len))/Math.max(1,c.y0-c.y1)));
      // Move the shoulder in sync with the hips on a low hand-off.
      // A late corrective bend at the reach limit bobs the head abruptly.
      const receive=play.underhand&&!!legs?.kneel;
      // Staying down after taking the ball, his hips and back come over to the stroke, not in one frame.
      const taking=play.rise?1:play.phase==='give'||play.phase==='lift'?1:play.knelt&&play.phase==='pet'?1-settled:0;
      // Lean over the supporting knee before lowering the hips, and unwind
      // the same lean as the hand pushes him back up.
      const leanFirst=play.phase==='pet'&&play.knelt?bend*(1-bend)*.4:0;
      crouch(bend*depth,(receive?.56*bend:.22*bend*taking)+leanFirst,true,receive||petting?1:0,upright,taking);
      if(taking&&play.target){
        const lateral=root.worldToLocal(ta.copy(play.target)).x;
        arms.turn(parts.torso,q.setFromAxisAngle(up,-Math.max(-.10,Math.min(.10,lateral/180))*bend*taking));
      }
      solve();
      // Still short of a low target: lean further over (at most ~25 degrees more).
      let short=0;for(let i=0;i<count;i++)if(!slots[i].rest&&!slots[i].idle)short=Math.max(short,slots[i].error*(play.phase==='give'||play.phase==='pet'?slots[i].weight:1));
      if(!receive&&short>1.5){pitch(parts.abdomen,-Math.min(play.phase==='give'?.17:.45,short/c.len*1.4)*bend);solve();}
    }else solve();
    if(play.phase==='give'&&play.target&&head&&bend>0){
      // Aim from the posed head, after the kneeling hips and shoulders moved.
      // Limit the correction so the neck never snaps around to the muzzle.
      head.getWorldQuaternion(q);
      ta.set(0,0,1).applyQuaternion(q);
      tb.copy(play.target).sub(head.getWorldPosition(tc)).normalize();
      const angle=ta.angleTo(tb);
      if(angle>1e-5){
        spread.setFromUnitVectors(ta,tb);
        q.identity().slerp(spread,Math.min(1,.65/angle)*bend);
        arms.turn(head,q);
      }
    }
    for(let i=0;i<count;i++)if(slots[i].grip>0)arms.grip(slots[i].side,slots[i].grip*slots[i].weight);
    for(let i=0;i<count;i++)if(slots[i].thigh){
      const s=slots[i],limb=arms.sides[s.side];
      const axis=ta.set(1,0,0).applyQuaternion(limb.palm.getWorldQuaternion(q));
      for(const finger of limb.fingers)if(finger[0])
        arms.turn(finger[0],wristQ.setFromAxisAngle(axis,(s.surface?.35:.75)*s.weight));
    }
    if((play.phase==='tease'||play.phase==='ready'||play.phase==='throw')&&!play.reaches?.length)
      arms.grip('L',0,2.5,0,0,Math.min(1,play.weight));
    // Stroking, the fingers part a little and each one finds the coat on its own, not one mitten.
    if(play.phase==='pet'&&play.normal&&count){
      const fingers=arms.sides.R.fingers,k=slots[0].weight;
      tc.set(0,0,1).applyQuaternion(palm.getWorldQuaternion(q));
      for(let f=0;f<fingers.length;f++){
        const chain=fingers[f];if(!chain?.[0])continue;
        arms.turn(chain[0],spread.setFromAxisAngle(tc,-(f-1.5)*.08*k));
        wrap(chain,k,.02*Math.sin(play.age*4.1+f*1.7));
      }
    }
  }
  function limitPlayHand(play,dt=1/60){
    const left=arms.sides.L.palm;
    const freeActive=play?.swing==null&&(play?.phase==='ready'||play?.phase==='throw');
    if(freeActive)freeRelease=true;
    left.getWorldPosition(handNow);root.worldToLocal(handNow);
    const distance=handNow.distanceTo(freeLast),maxFree=300*dt;
    if(freeSeen&&freeRelease&&distance>maxFree){
      handAim.copy(handNow).sub(freeLast).setLength(maxFree).add(freeLast);
      root.localToWorld(handAim);left.getWorldQuaternion(handTurn);
      arms.reachTo(handAim,'L',handLimit);
      left.getWorldPosition(handNow);root.worldToLocal(handNow);
    }else if(!freeActive)freeRelease=false;
    freeLast.copy(handNow);freeSeen=true;
    if(!play){handTracked=false;return;}
    if((play.phase==='tease'||play.phase==='ready'||play.phase==='throw')&&play.swing==null){
      palm.getWorldPosition(handNow);root.worldToLocal(handNow);
      const release=play.phase==='ready'&&play.age>=1.20||play.phase==='throw'&&play.age<=.12;
      const max=(release?700:250)*headDt;
      if(handTracked&&handNow.distanceTo(handLast)>max){
        handAim.copy(handNow).sub(handLast).setLength(max).add(handLast);
        root.localToWorld(handAim);
        palm.getWorldQuaternion(handTurn);
        arms.reachTo(handAim,'R',handLimit);
        palm.getWorldPosition(handNow);root.worldToLocal(handNow);
      }
      handLast.copy(handNow);handTracked=true;
    }else handTracked=false;
  }
  // Each finger bends round her head (and the neck below it) until its joints lie on the coat.
  function wrap(chain,k,stir){
    if(!chain[1]||!chain[2])return;
    const centre=by.copy(coatAt).addScaledVector(coatUp,-COAT_R);
    bx.set(1,0,0).applyQuaternion(palm.getWorldQuaternion(q));
    for(let j=0;j<3;j++){
      at(chain[j],bz);
      if(j<2)at(chain[j+1],line);else line.copy(bz).sub(at(chain[1],ta)).multiplyScalar(.9).add(bz);
      line.sub(bz);
      // The bend (towards the palm) that leaves the far end of this joint a finger's half above the coat.
      let lo=-.3,hi=1.45;
      for(let n=0;n<8;n++){
        const a=(lo+hi)/2;
        if(ta.copy(line).applyAxisAngle(bx,-a).add(bz).distanceTo(centre)>COAT_R+.9)lo=a;else hi=a;
      }
      arms.turn(chain[j],spread.setFromAxisAngle(bx,-(lo+stir)*k));
    }
  }
  const coatAt=new T.Vector3(),coatUp=new T.Vector3(),COAT_R=5.5;
  const opts={weight:1,hand:null,contact:null,elbowOut:0,relax:0};
  const wristQ=new T.Quaternion(),restQ=new T.Quaternion(),line=new T.Vector3(),digits=new T.Vector3(),restAt=new T.Vector3();
  const supportQ=new T.Quaternion(),supportGoal=new T.Vector3(),supportDir=new T.Vector3();
  let stroking=false,sink=0,settled=1,petSupport=0,playPhasePet=false,unkneltPet=false,kneltPet=false,petRestAge=0;
  function limitRestWrist(limb,limit,weight){
    at(limb.palm,line).sub(at(limb.fore,ta)).normalize();
    digits.set(0,1,0).applyQuaternion(limb.palm.getWorldQuaternion(q));
    const angle=digits.angleTo(line);
    if(angle>limit)arms.turn(limb.palm,q.identity().slerp(wristQ.setFromUnitVectors(digits,line),1-limit/angle),weight);
  }
  function solve(){
    for(let i=0;i<count;i++){
      const s=slots[i];
      // Near the knee and to the outside of the thigh, elbow well out: nearer the hip the
      // forearm runs through the bent-over waist.
      if(s.rest)legs.thighTop(0,s.goal,10,giving?.88:1).addScaledVector(right,giving?-10:-12);
      if(s.rest && stroking)s.goal.addScaledVector(forward,3);
      opts.weight=s.weight;opts.hand=s.oriented?s.hand:null;opts.contact=s.rest && stroking?null:s.contact;opts.elbowOut=s.out;
      // Chair and thigh support targets are fitted to the fixed shoulder socket.
      opts.shoulderFollow=!chairMode&&!ballPose;
      opts.localSolve=fastNeutral || giving || s.carry;
      if(s.rest && (giving || stroking || playPhasePet) && s.weight>0){
        if(giving||petSupport>0||playPhasePet){
          legs.thighTop(0,tb,0,1);
          legs.thighTop(0,tc,0,.65);
          // Fingers forward and a little inward, thumb towards his body.
          handFrame(supportQ,tb.sub(tc).normalize().addScaledVector(right,giving?0:.3).addScaledVector(up,kneltPet?-.22:0),tc.set(0,-1,0));
          // Not kneeling, the hand rests at the knee; higher up pushes the elbow out.
          legs.thighTop(0,supportGoal,giving?11:playPhasePet?5:10.2,unkneltPet?1:.8).addScaledVector(right,-2);
          if(stroking){
            supportGoal.y-=sink;
            // Shift a little along the knee as his weight settles, keeping the palm supported.
            if(kneltPet)supportGoal.addScaledVector(forward,1.2*Math.sin(petRestAge*Math.PI/2)*settled);
          }
          if(!giving && legs.kneeling===-1){
            supportGoal.addScaledVector(right,-8);
            supportGoal.y+=1.3;
          }
          const scale=arms.sides[s.side].palm.getWorldScale(supportDir).x;
          supportGoal.addScaledVector(supportDir.copy(contacts.face).applyQuaternion(supportQ),-scale);
        }
        const w=s.weight, k=w;
        at(parts.armL,restAt).addScaledVector(up,-51).addScaledVector(right,-5).addScaledVector(forward,-4);
        // During the first reach his hands pass close to his thighs.
        // A wide clearance arc makes both arms look like a balancing pose.
        s.goal.lerpVectors(restAt,s.goal,k).addScaledVector(right,-(playPhasePet||stroking?1.5:12)*Math.sin(Math.PI*k)**2);
        s.goal.y+=(playPhasePet||stroking?2:6)*Math.sin(Math.PI*k)**2;
        handFrame(restQ,tc.copy(up).negate().addScaledVector(forward,.12),right);
        restQ.slerp(s.hand,k);s.hand.copy(restQ);
        if(giving||petSupport>0||playPhasePet){
          const blend=k**4*(giving||playPhasePet?1:petSupport);
          s.goal.lerp(supportGoal,blend);
          s.hand.slerp(supportQ,blend);
        }
        opts.weight=1;opts.contact=null;
      }else if(s.rest && s.weight>0 && s.weight<1){
        const limb=arms.sides[s.side];
        restAt.copy(contacts.face);limb.palm.localToWorld(restAt);
        const clearance=4*s.weight*(1-s.weight);
        s.goal.lerpVectors(restAt,s.goal,s.weight).addScaledVector(right,-(giving?20:5)*clearance);
        s.goal.y+=(giving?12:4)*clearance;
        if(stroking)s.goal.y+=8*clearance;
        limb.palm.getWorldQuaternion(restQ).slerp(s.hand,s.weight);
        s.hand.copy(restQ);opts.weight=1;opts.contact=contacts.face;
      }
      opts.relax=s.thigh?(s.supportWrist?0:s.surface?0:s.weight):s.rest&&giving?0:stroking?.48*(s.rest?1-petSupport:1):0;
      // Keep the free elbow below the shoulder and slightly outside the thigh.
      // A fixed world-space pole avoids changing sides near full reach.
      if(s.carry&&arms.carryBlend>0){
        carryPole.copy(up).negate().addScaledVector(right,s.side==='L'?-.35:.35).addScaledVector(forward,-.2);
        opts.bend=carryPole;opts.bendWeight=arms.carryBlend;
      }else if(s.supportWrist){
        chairPole.set(0,-1,0).applyQuaternion(s.hand);
        opts.bend=chairPole;opts.bendWeight=s.supportWrist;
      }else if(ballPose&&s.side==='R'){
        // With a ball at his chest the elbow hangs beside the ribs.
        // It bends one way only: behind him while the arm hangs or winds back, below it in front.
        tc.copy(up).negate().addScaledVector(forward,-.65).addScaledVector(right,.04);
        opts.bend=tc;opts.bendWeight=1;
      }else if(s.rest && giving){
        tc.copy(right).multiplyScalar(.15).addScaledVector(up,-.4).addScaledVector(forward,-1);
        opts.bend=tc;opts.bendWeight=1;
      }else if(s.rest && stroking){
        // Elbow bent back beside his ribs, not held out at chest height.
        tc.copy(right).multiplyScalar(.15).addScaledVector(up,-.4).addScaledVector(forward,-1);
        opts.bend=tc;opts.bendWeight=1;
      }else{opts.bend=null;opts.bendWeight=0;}
      const fadeRange=playPhasePet||stroking?.15:.1;
      const fadeLimb=s.rest && (giving||playPhasePet||stroking) && s.weight<fadeRange?arms.sides[s.side]:null;
      const fadeBones=fadeLimb?[fadeLimb.arm,fadeLimb.fore,fadeLimb.palm]:null;
      const fadePose=fadeBones?.map(b=>b.quaternion.clone());
      const seatedPalmY=s.thigh&&!s.surface?s.goal.y+4.1:0;
      const thighLimb=s.thigh?arms.sides[s.side]:null;
      const thighBase=thighLimb?thighBases[s.side]:null;
      if(thighLimb){
        thighBase[0].copy(thighLimb.arm.quaternion);
        thighBase[1].copy(thighLimb.fore.quaternion);
        thighBase[2].copy(thighLimb.palm.quaternion);
      }
      s.error=arms.reachTo(s.goal,s.side,opts).error;
      if(stroking&&(!s.rest||petSupport<1)&&s.weight>0&&s.oriented){
        // Fit the hand to the actual crouched forearm. Rotate about the
        // contact point, solving again for the displaced wrist.
        const limb=arms.sides[s.side];
        at(limb.palm,line).sub(at(limb.fore,ta)).normalize();
        digits.set(0,1,0).applyQuaternion(s.hand);
        const angle=digits.angleTo(line),limit=.52;
        if(angle>limit){
          wristQ.setFromUnitVectors(digits,line);
          q.identity().slerp(wristQ,(1-limit/angle)*(s.rest?1-petSupport:1));
          s.hand.premultiply(q);
          s.error=arms.reachTo(s.goal,s.side,opts).error;
        }
      }
      if((s.give || s.rest || s.thigh) && s.weight > 0) {
        const limb=arms.sides[s.side];
        // Preserve the actual pad position through the entire sit/stand blend.
        const scale=limb.palm.getWorldScale(new T.Vector3()).x;
        const actual=limb.palm.getWorldQuaternion(new T.Quaternion());
        const contact=s.give?contacts.ball:s.rest&&stroking&&petSupport>0?contacts.face:s.rest && (giving || stroking)?null:contacts.face;
        const anchor=limb.palm.getWorldPosition(new T.Vector3())
          .addScaledVector(contact?contact.clone().applyQuaternion(actual):new T.Vector3(),scale);
        if(s.give)anchor.lerp(s.goal,s.weight**4);
        s.hand.copy(actual);
        opts.weight=1;opts.contact=contact;
        for(let n=0;n<3;n++){
          at(limb.palm,line).sub(at(limb.fore,ta)).normalize();
          digits.set(0,1,0).applyQuaternion(s.hand);
          const angle=digits.angleTo(line);
          const limit=s.thigh?s.limit:s.rest&&giving?Math.PI:s.rest&&stroking?Math.PI-(Math.PI-1.35)*settled:.5;
          if(angle<=limit)break;
          wristQ.setFromUnitVectors(digits,line);
          const blend=Math.min(1,s.weight/.02);
          q.identity().slerp(wristQ,(1-limit/angle)*blend*blend*(3-2*blend));
          s.hand.premultiply(q);
          if(thighLimb)resetThigh(thighLimb,thighBase);
          s.error=arms.reachTo(anchor,s.side,opts).error;
        }
        if(s.thigh&&!s.surface){
          for(let n=0;n<4;n++){
            const delta=seatedPalmY-at(limb.palm,line).y;
            if(Math.abs(delta)<.1)break;
            anchor.y+=delta*s.weight**3;
            if(thighLimb)resetThigh(thighLimb,thighBase);
            s.error=arms.reachTo(anchor,s.side,opts).error;
          }
        }
      } else if(s.limit&&s.weight>0){
        const limb=arms.sides[s.side];
        at(limb.palm,line).sub(at(limb.fore,ta)).normalize();
        digits.set(0,1,0).applyQuaternion(limb.palm.getWorldQuaternion(q));
        const angle=digits.angleTo(line);
        if(angle>s.limit)arms.turn(limb.palm,q.identity().slerp(wristQ.setFromUnitVectors(digits,line),1-s.limit/angle),s.weight);
      }
      if(s.carry){
        // Limiting the wrist moves the palm pad: plant it again.
        const limb=arms.sides[s.side];
        ta.copy(contacts.face).applyQuaternion(limb.palm.getWorldQuaternion(q)).multiplyScalar(limb.palm.getWorldScale(tb).x)
          .add(limb.palm.getWorldPosition(tc));
        if(arms.boundCarryWrist(s.side,Math.PI/3)){
          opts.weight=1;opts.hand=limb.palm.getWorldQuaternion(wristQ);opts.contact=contacts.face;
          arms.reachTo(ta,s.side,opts);
          arms.boundCarryWrist(s.side,Math.PI/3);
        }
      }
      if(thighLimb && (!fastNeutral || s.weight<.3)){
        const u=Math.min(1,s.weight/.3), k=u*u*(3-2*u);
        thighLimb.arm.quaternion.copy(thighResult.copy(thighBase[0]).slerp(thighLimb.arm.quaternion,k));
        thighLimb.fore.quaternion.copy(thighResult.copy(thighBase[1]).slerp(thighLimb.fore.quaternion,k));
        thighLimb.palm.quaternion.copy(thighResult.copy(thighBase[2]).slerp(thighLimb.palm.quaternion,k));
        if(fastNeutral||giving)thighLimb.arm.updateWorldMatrix(true,true);
        else root.updateMatrixWorld(true);
      }
      if(s.rest&&(giving||stroking||playPhasePet))unwring(arms.sides[s.side],s.weight);
      if(fadeBones){
        const u=Math.min(1,s.weight/fadeRange), k=u*u*(3-2*u);
        fadeBones.forEach((b,j)=>b.quaternion.copy(fadePose[j].slerp(b.quaternion.clone(),k)));
        if(giving||fastNeutral)fadeBones[0].updateWorldMatrix(true,true);
        else root.updateMatrixWorld(true);
      }
    }
  }
  // Measure reach once in the standing bind pose. The first pet or
  // leash clip may arrive mid-squat, before the training pose fades.
  // Its shoulder height must never become the reference for later pets.
  if(palm && parts.armR && parts.foreR){
    root.updateMatrixWorld(true);
    right.set(1,0,0).applyQuaternion(root.getWorldQuaternion(rootQ));
    calibrate();
  }
  return {restore,apply,head:playHead,hand:limitPlayHand,palm,arms,get stooping(){return stoopShown>0;}};
}
