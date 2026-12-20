// The shared arm solver runs in centimetres. The meadow faces +Z and
// the left palm is on +X, alongside the first dog's lead.
const ease=x=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u);};
export const THROW_AT=1.65;
export function heldSize(beat,palm){
  if(beat?.pickup)return 1;
  return palm&&beat&&beat.t<THROW_AT?ease((beat.t-.91)/.29):beat?.size;
}
export function throwPose(T,beat){
  if(!beat)return;
  const t=beat.t,side=beat.round?-1:1;
  const weight=ease((t-.53)/.48)*(1-ease((t-1.86)/.66));
  if(!weight)return;
  // Integrate a trapezoid of speed. Start lifting on the backswing so
  // the hand is above the chest by release, then finish at eye level.
  const draw=ease((t-.9)/.38),u=Math.min(.59,Math.max(0,t-1.24));
  const swing=(u<.13?u*u/.26:u>.46 ? .46-(.59-u)**2/.26:u-.065)/.46;
  const grip=1-.88*ease((t-1.626)/.15);
  const target=new T.Vector3(side*(31+7*draw+16*swing),106-20*draw+85*swing,22-32*draw+58*swing);
  return {reaches:[{side:beat.round?'R':'L',target,weight,style:'grip',grip}]};
}

// Palm +Y points to the fingers and -Z out of the hand. Open the
// knuckles enough to surround the 11 cm ball, retaining the distal curl.
// Undo this local overlay before handing the bones back to the shared rig.
export function throwingHand(T){
  const initial=new T.Quaternion(),scoop=new T.Quaternion();
  let gathering=false;
  const saved=new Map(),world=new T.Quaternion(),local=new T.Quaternion();
  const euler=new T.Euler(),open=[.45,.73,.91,.86];
  function turn(bone,angle){
    if(!bone)return;
    saved.set(bone,bone.quaternion.clone());
    bone.rotateX(angle);
  }
  return {restore(){
    for(const [bone,q] of saved)bone.quaternion.copy(q);
    saved.clear();
  },cup(palm,bones,beat,reach){
    const side=beat.pickup||beat.round?'r':'l',w=reach.weight;
    // Supinate the forearm so fingers lead the swing and the thumb
    // stays on the outside. Extend through the elbow on follow-through.
    const forward=beat.pickup?0:ease((beat.t-1.64)/.18);
    world.setFromEuler(euler.set(1.38+.38*forward,beat.round?-.35:.35,0,'YXZ'));
    if(beat.pickup){
      // Interpolate from a fixed wrist frame. The elbow solver changes
      // branch on the way down, so its moving frame can flip the palm.
      if(!gathering)palm.getWorldQuaternion(initial);
      scoop.setFromEuler(euler.set(-.29,0,Math.PI,'YXZ'));
      if(beat.pickup.hold)world.setFromEuler(euler.set(1.38,-.35,0,'YXZ'));
      else world.copy(initial);
      world.slerp(scoop,beat.pickup.bend);
    }
    gathering=!!beat.pickup;
    palm.parent.getWorldQuaternion(local).invert().multiply(world);
    saved.set(palm,palm.quaternion.clone());
    palm.quaternion.slerp(local,beat.pickup?1:w);
    for(let i=0;i<4;i++)turn(bones['fseg-'+side+'-'+i+'-a'],w*reach.grip*open[i]);
    palm.updateWorldMatrix(true,true);
    return palm.localToWorld(new T.Vector3(0,.19,-.20));
  }};
}

// Cache the release offset, not the moving palm. A linear correction to
// the first flight preserves gravity and vanishes at the original bounce.
export function throwContact(T){
  const offset=new T.Vector3(),last=new T.Vector3();
  let round=-1,sample=-1,time=-1;
  return (ball,beat,palm,origin)=>{
    if(!beat||beat.t<.8||beat.t>=THROW_AT+1.06){round=sample=-1;return;}
    const elapsed=beat.t-THROW_AT;
    if(elapsed<=0){
      round=-1;
      if(palm){
        ball.copy(palm);
        last.copy(palm).sub(origin);
        time=elapsed;sample=beat.round;
      }else sample=-1;
      return;
    }
    if(round!==beat.round){
      round=beat.round;
      offset.set(0,0,0);
      if(palm&&elapsed<.13){
        offset.copy(palm).sub(origin);
        // A frame can straddle release. Interpolate in owner space so a
        // slow frame does not add the follow-through to the launch height.
        if(sample===round&&elapsed-time<.131)offset.lerp(last,elapsed/(elapsed-time));
        offset.x-=(round?-1:1)*.25;
        offset.y-=.975;
      }
    }
    ball.addScaledVector(offset,1-elapsed/1.06);
  };
}

// Hold the first round on the settled ball while the owner kneels. The
// second wind-up resumes the original clock with the ball still in hand.
export const PICKUP_TIME=1.65;
export function pickupBeat(beat,elapsed,rest,spin){
  if(elapsed<0||elapsed>=PICKUP_TIME+1.9)return beat;
  const down=ease(elapsed/.92),rise=ease((elapsed-1.15)/1.12);
  const bend=down*(1-rise);
  const grip=ease((elapsed-.87)/.25),hold=ease((elapsed-1)/.16);
  const pickup={bend,grip,hold,weight:ease(elapsed/.64),rest,spin,rise};
  return {...beat,pickup,size:1,label:rise===1?beat.label:'撿球・Pick up'};
}

export function pickupPose(T,beat){
  const {bend,weight,grip,rest}=beat.pickup;
  if(!weight)return;
  const next=throwPose(T,beat)?.reaches[0];
  const target=new T.Vector3(-31,106,22);
  if(next)target.lerp(next.target,next.weight);
  target.lerp(new T.Vector3(rest.x*100,0,rest.z*100),bend);
  // Sweep in front of the planted knee instead of lifting through it.
  target.z+=24*4*bend*(1-bend);
  return {underhand:true,bend,target:new T.Vector3(0,0,0),
    reaches:[{side:'R',target,weight,style:'grip',grip:.24+.76*grip},
      // Carry the spare lead above the bent knee as the torso turns.
      {side:'L',target:new T.Vector3(9,74,45),weight:bend,style:'grip',grip:.84}]};
}
