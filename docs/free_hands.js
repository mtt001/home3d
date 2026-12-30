export {createPetWrists} from './pet_wrists.js';
// Free hands follow the trouser seam in the plane of the gait.
// One stride of each free arm: a few harmonics after a measured walk (CMU
// 16_19), angles in radians forward of hanging. Upper-arm swing (well back
// past the hip, then a little past it in front), elbow bend (straighter going
// back, more on the forward swing, trailing the shoulder). `at` is the share of the walk cycle where this hand is in front.
const STRIDE={at:{L:.77,R:.27},upper:[-.23,.293,.006],elbow:[.512,.09,0],trail:.07,out:.48,inward:1.6};
// Extra curl of a swinging hand's fingers, index to little, over its joints.
const RELAX=[.10,.145,.19,.24],LOOSE=[.3,.24,.15,.05],SHARE=[.36,.4,.24];
export function createFreeHands({THREE,parts,sides,turn,clampNumber,root}){
  const bodyQ=new THREE.Quaternion(),hipA=new THREE.Vector3(),hipB=new THREE.Vector3(),seamDir=new THREE.Vector3();
  const shoulder=new THREE.Vector3(),elbow=new THREE.Vector3(),wrist=new THREE.Vector3();
  const qc=new THREE.Quaternion(),qd=new THREE.Quaternion();
  // Free hands follow the trouser seam. The hip spacing and the two arm
  // segments determine the reach, so a change in figure scale follows the bones.
  const seamAcross=new THREE.Vector3(), seamForward=new THREE.Vector3();
  const seamUpper=new THREE.Vector3(), seamFore=new THREE.Vector3(), seamNow=new THREE.Vector3();
  const seamX=new THREE.Vector3(), seamY=new THREE.Vector3(), seamZ=new THREE.Vector3();
  const seamMatrix=new THREE.Matrix4(), seamHand=new THREE.Quaternion();
  const thumbDir=new THREE.Vector3(),thumbCross=new THREE.Vector3();
  const history=[0,1].map(()=>[0,1,2].map(()=>new THREE.Quaternion()));
  const joints=[[sides.L.arm,sides.L.fore,sides.L.palm],[sides.R.arm,sides.R.fore,sides.R.palm]];
  let ready=false,abduction=0,vertical=0;
  function direction(out,angle){
    out.copy(seamAcross).multiplyScalar(abduction).addScaledVector(seamForward,vertical*Math.sin(angle));
    out.y=-vertical*Math.cos(angle);
  }
  // Turn the arm onto seamUpper / seamFore, the palm towards the thigh.
  function lay(s,weight,walking,most=Math.PI/9){
    s.arm.getWorldPosition(shoulder);
    s.fore.getWorldPosition(elbow);
    seamNow.copy(elbow).sub(shoulder).normalize();
    turn(s.arm,qc.setFromUnitVectors(seamNow,seamUpper),weight);
    s.fore.getWorldPosition(elbow);s.palm.getWorldPosition(wrist);
    seamNow.copy(wrist).sub(elbow).normalize();
    turn(s.fore,qc.setFromUnitVectors(seamNow,seamFore),weight);
    // Local +Y follows the forearm; local -Z is the palm face.
    s.fore.getWorldPosition(elbow);s.palm.getWorldPosition(wrist);
    seamY.copy(wrist).sub(elbow).normalize();
    seamZ.copy(seamAcross).multiplyScalar(s.sign);
    seamZ.addScaledVector(seamY,-seamZ.dot(seamY)).normalize();
    seamX.crossVectors(seamY,seamZ).normalize();
    seamMatrix.makeBasis(seamX,seamY,seamZ);
    seamHand.setFromRotationMatrix(seamMatrix);
    s.palm.getWorldQuaternion(qd);
    qc.copy(seamHand).multiply(qd.invert());
    turn(s.palm,qc,weight);
    // Roll the wrist slightly toward the thumb side while retaining an inward palm.
    if(s.thumb){
      s.thumb.getWorldPosition(thumbDir);s.palm.getWorldPosition(wrist);
      thumbDir.sub(wrist).normalize();
      const roll=Math.atan2(seamY.dot(thumbCross.crossVectors(thumbDir,seamForward)),thumbDir.dot(seamForward));
      turn(s.palm,qc.setFromAxisAngle(seamY,clampNumber(roll,-most,most)),weight);
    }
    // During a stride, open the thumb web just enough to keep the thumb forward.
    if(s.thumb&&walking>0){
      s.thumb.getWorldPosition(seamNow);s.palm.getWorldPosition(wrist);
      seamNow.sub(wrist);
      const length=seamNow.length();
      if(length>0){
        seamNow.multiplyScalar(1/length);
        const open=clampNumber((.76-seamNow.dot(seamForward))/.17,0,1)*.29*weight*walking;
        if(open>0){
          if(!s.thumbMoved)s.thumbRest.copy(s.thumb.position);
          s.thumbMoved=true;
          seamNow.addScaledVector(seamForward,open).normalize().multiplyScalar(length).add(wrist);
          s.thumb.parent.worldToLocal(seamNow);
          s.thumb.position.copy(seamNow);s.thumb.updateMatrixWorld(true);
        }
      }
    }
  }
  // The walking arm: it swings fore and aft beside the hip, in his own frame,
  // with the hand just outside the line of the thigh. `pace` is 0 at a
  // standstill and 1 at an ordinary indoor walk.
  function stride(side,weight,cycle,pace,free,brisk){
    const s=sides[side];
    if(!s?.arm||!s.fore||!s.palm||!parts.thighL||!parts.thighR||weight<=0)return;
    root.getWorldQuaternion(bodyQ);
    seamAcross.set(1,0,0).applyQuaternion(bodyQ).setY(0).normalize();
    seamForward.set(seamAcross.z,0,-seamAcross.x);
    s.arm.getWorldPosition(shoulder);
    s.fore.getWorldPosition(elbow);
    s.palm.getWorldPosition(wrist);
    const upper=shoulder.distanceTo(elbow),lower=elbow.distanceTo(wrist);
    if(!upper||!lower)return;
    parts.thighL.getWorldPosition(hipA);parts.thighR.getWorldPosition(hipB);
    const hipWidth=hipA.distanceTo(hipB),turnAt=2*Math.PI*(cycle-STRIDE.at[side]);
    const forward=Math.cos(turnAt),late=Math.cos(turnAt-2*Math.PI*STRIDE.trail);
    const a=STRIDE.upper,e=STRIDE.elbow;
    const swing=pace*(a[0]+a[1]*forward+a[2]*Math.cos(2*turnAt));
    // A slow arm hangs straighter; the bend never leaves 10 to 35 degrees.
    const bend=clampNumber(.26+pace*(e[0]-.26+e[1]*late+e[2]*(2*late*late-1)),.2,.6);
    // Wrist the same small way outside the hip all through the stride, coming
    // in a touch in front; the elbow stays a shade further out than the hand.
    const reach=upper+lower,scale=hipWidth/21.6;
    const lateral=hipA.add(hipB).multiplyScalar(.5).sub(shoulder).dot(seamAcross)
      +s.sign*(hipWidth*(.5+STRIDE.out)-STRIDE.inward*scale*pace*Math.max(0,forward));
    const limit=Math.sin((free?7.2:9)*Math.PI/180),line=clampNumber(lateral/reach,-limit,limit),high=clampNumber(line+s.sign*.045,-limit,limit);
    const low=clampNumber((line*reach-high*upper)/lower,-limit*1.5,limit*1.5);
    abduction=high;vertical=Math.sqrt(1-abduction*abduction);
    direction(seamUpper,swing);
    abduction=low;vertical=Math.sqrt(1-abduction*abduction);
    direction(seamFore,swing+bend);
    // Palm square to the thigh, turned neither up nor forward.
    // The thumb's root eases forward only once the swing is nearly all in.
    lay(s,weight,clampNumber((weight-.85)/.15,0,1),0);
    s.palm.getWorldQuaternion(qd);
    seamX.set(1,0,0).applyQuaternion(qd);
    for(let f=0;f<s.fingers?.length;f++)for(let j=0;j<3;j++){
      const joint=s.fingers[f]?.[j];
      if(joint)turn(joint,qc.setFromAxisAngle(seamX,-(free?LOOSE[f]+brisk*(RELAX[f]-LOOSE[f]):LOOSE[f])*SHARE[j]*weight));
    }
  }
  function freeHand(side,weight,phase,dt,walking,blend=1,clock) {
    const s=sides[side];
    if(!s?.arm||!s.fore||!s.palm||!parts.thighL||!parts.thighR||weight<=0)return;
    parts.thighR.getWorldPosition(seamAcross);
    parts.thighL.getWorldPosition(seamNow);
    seamAcross.sub(seamNow).setY(0);
    const hipWidth=seamAcross.length();
    if(!hipWidth)return;
    seamAcross.multiplyScalar(1/hipWidth);
    seamForward.set(seamAcross.z,0,-seamAcross.x);
    s.arm.getWorldPosition(shoulder);
    s.fore.getWorldPosition(elbow);
    s.palm.getWorldPosition(wrist);
    const upper=shoulder.distanceTo(elbow),lower=elbow.distanceTo(wrist);
    if(!upper||!lower)return;
    // Opposite arms use the existing step clock, with a longer forward arc.
    const swing=phase*(phase<0?15:25)*Math.PI/180;
    parts['thigh'+side].getWorldPosition(seamNow);
    const lateral=seamNow.sub(shoulder).dot(seamAcross)+s.sign*hipWidth*(clock==null ? .60 : .575);
    const limit=Math.sin((clock==null?8:7.2)*Math.PI/180);
    abduction=clampNumber(lateral/(upper+lower)+s.sign*.012,-limit,limit);
    vertical=Math.sqrt(1-abduction*abduction);
    // A small bend straddles the seam at rest. Both wrist and middle finger
    // stay in the sagittal plane of the swing.
    const bend=(15+walking*(15+5*phase))*Math.PI/180;
    const fore=(4.5*(1-walking)+walking*(12+6*Math.max(0,phase)))*Math.PI/180+swing;
    direction(seamUpper,fore-bend);
    direction(seamFore,fore);
    lay(s,weight,walking);
    if(clock!=null)turn(s.palm,qc.setFromAxisAngle(seamY,.021*Math.sin(clock*.84+s.sign)),weight*(1-walking));
    // Limit the local joints from the last displayed frame while the free pose
    // takes over. Once it has, the arms must keep up with the stride.
    if(ready&&dt>0){
      const prev=history[side==='L'?0:1],bones=joints[side==='L'?0:1];
      for(let i=0;i<3;i++){
        const q=bones[i].quaternion,angle=prev[i].angleTo(q),limit=((i===2?2.4:1.2+.3*walking*weight)+9*blend*blend*blend)*dt;
        if(angle>limit)q.slerp(prev[i],1-limit/angle);
      }
      s.arm.updateMatrixWorld(true);
    }

  }
  // A hand on a lead: swing the elbow in round the line from shoulder to wrist,
  // to at most 9 degrees out. The wrist and the hand do not move at all.
  function tuck(side,weight){
    const s=sides[side];
    if(!s?.arm||!s.fore||!s.palm||weight<=0)return;
    root.getWorldQuaternion(bodyQ);
    seamAcross.set(s.sign,0,0).applyQuaternion(bodyQ).setY(0).normalize();
    s.arm.getWorldPosition(shoulder);
    s.fore.getWorldPosition(elbow).sub(shoulder);
    s.palm.getWorldPosition(wrist).sub(shoulder).normalize();
    // The elbow is `seamUpper` on the line plus `seamFore` off it, which turns.
    seamUpper.copy(wrist).multiplyScalar(elbow.dot(wrist));
    seamFore.copy(elbow).sub(seamUpper);
    seamNow.crossVectors(wrist,seamFore);
    const goal=Math.tan(9*Math.PI/180)*Math.max(0,-elbow.y),a=seamFore.dot(seamAcross),b=seamNow.dot(seamAcross);
    const off=elbow.dot(seamAcross),most=Math.hypot(a,b);
    if(off<=goal||most<1e-6)return;
    const middle=Math.atan2(b,a),half=Math.acos(clampNumber((goal-seamUpper.dot(seamAcross))/most,-1,1));
    const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
    const one=wrap(middle+half),two=wrap(middle-half),angle=Math.abs(one)<Math.abs(two)?one:two;
    s.palm.getWorldQuaternion(seamHand);
    turn(s.arm,qc.setFromAxisAngle(wrist,clampNumber(angle,-1.6,1.6)*weight));
    s.palm.getWorldQuaternion(qd);
    turn(s.palm,qc.copy(seamHand).multiply(qd.invert()));
  }
  freeHand.tuck=tuck;
  freeHand.stride=stride;
  freeHand.remember=()=>{
    for(let i=0;i<2;i++){
      const bones=joints[i];
      for(let j=0;j<3;j++)if(bones[j])history[i][j].copy(bones[j].quaternion);
    }
    ready=true;
  };
  freeHand.reset=()=>{ready=false;};
  return freeHand;
}

export function supportHand(gait,root,reach,i,k,seatMemo,armsT,armRest,seatTmp,expressive,real,legacy,idle){
  const SEAT_HAND = .8; // how far from hip to knee a resting hand lies
  // Towards the knees, so the arms hang nearly straight and the elbows stay by his sides.

  // Activity poses retain the original seated support beneath their own reaches.
  reach.legacySeat=legacy;
  reach.surfaceEligible=idle;
  reach.armRest=armsT;
  reach.neutral=Math.abs(seatMemo)<20&&idle;
  const onCloth=real && reach.neutral && !reach.legacySeat;
  gait.thighTop(i, reach.target, reach.legacySeat ? 6.8 : 9.5, reach.legacySeat ? SEAT_HAND : onCloth ? .83 : .95);
  // The hanging trousers sit below the old padded thigh surface.
  if(onCloth){
    const high=Math.max(0,seatMemo-7);
    reach.target.y-=((i?1.32:2.08)-.084*Math.max(0,seatMemo)-high*(i ? .125 : .105))*k*k;
  }
  reach.weight = k; reach.wrist = .5;
  if(expressive)reach.target.y += 2.5*Math.sin(Math.PI*k);
  if (armsT > 0.01) {
    root.worldToLocal(seatTmp.copy(reach.target));
    seatTmp.set((seatTmp.x < 0 ? -1 : 1) * armRest.half, 0, seatTmp.z - 4);
    root.localToWorld(seatTmp); seatTmp.y = armRest.top + 0.4;
    reach.target.lerp(seatTmp, armsT*armsT*(3-2*armsT));
  }
}
