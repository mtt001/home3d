// The shared arm solver runs in centimetres. The meadow faces +Z and
// the left palm is on +X, alongside the first dog's lead.
const ease=x=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u);};
export const THROW_AT=1.65;
export function heldSize(beat,palm){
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
    const side=beat.round?'r':'l',w=reach.weight;
    // Supinate the forearm so fingers lead the swing and the thumb
    // stays on the outside. Extend through the elbow on follow-through.
    const forward=ease((beat.t-1.64)/.18);
    world.setFromEuler(euler.set(1.38+.38*forward,beat.round?-.35:.35,0,'YXZ'));
    palm.parent.getWorldQuaternion(local).invert().multiply(world);
    saved.set(palm,palm.quaternion.clone());
    palm.quaternion.slerp(local,w);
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
