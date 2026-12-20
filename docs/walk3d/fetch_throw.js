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
  const draw=ease((t-.92)/.45),swing=ease((t-1.35)/.48);
  const grip=1-.85*ease((t-1.57)/.14);
  const target=new T.Vector3(side*(31+7*draw+9*swing),106-20*draw+47*swing,22-32*draw+61*swing);
  return {reaches:[{side:beat.round?'R':'L',target,weight,style:'grip',grip}]};
}

// Cache the release offset, not the moving palm. A linear correction to
// the first flight preserves gravity and vanishes at the original bounce.
export function throwContact(T){
  const offset=new T.Vector3();
  let round=-1;
  return (ball,beat,palm,origin)=>{
    if(!beat||beat.t<.8||beat.t>=THROW_AT+1.06){round=-1;return;}
    const elapsed=beat.t-THROW_AT;
    if(elapsed<=0){
      round=-1;
      if(palm)ball.copy(palm);
      return;
    }
    if(round!==beat.round){
      round=beat.round;
      offset.set(0,0,0);
      if(palm&&elapsed<.13){
        offset.copy(palm).sub(origin);
        offset.x-=(round?-1:1)*.25;
        offset.y-=.975;
      }
    }
    ball.addScaledVector(offset,1-elapsed/1.06);
  };
}
