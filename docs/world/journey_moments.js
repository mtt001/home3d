// The little things of a walk: the dogs sit at the kerb until he sets off, 瑪吉 (狗-1) pulls ahead on the way to what
// she wants to smell, 莎拉 (狗-2) takes her time over it, and once a walk he crouches to pick up after her.
import {SNIFF_REACH_CM} from './journey_behavior.js';

export const PICKUP_SECONDS=6,PICKUP_AFTER_CM=200,AHEAD_CM=80,HEAD_HEIGHT=160;

/** One stop to pick up, just after 莎拉's first sniff that is clear of every crossing. */
export function pickupStop(sniffs,crossings,length){
  for(const sniff of sniffs){
    if(sniff.dog!==1)continue;
    const distance=sniff.distance+PICKUP_AFTER_CM;
    if(distance<length-1000&&!crossings.some(c=>distance>c.distance-300&&distance<c.end+300))
      return {kind:'pickup',distance,duration:PICKUP_SECONDS,dog:sniff.dog};
  }
  return null;
}

/** How far ahead of her place 瑪吉 is, `d` along the path: out and back before the stop, never a jump. */
export function pullAhead(sniff,d){
  if(!sniff||sniff.dog!==0||!(d<sniff.distance))return 0;
  return AHEAD_CM*Math.sin(Math.PI*Math.min(1,(sniff.distance-d)/SNIFF_REACH_CM));
}

const ramp=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
/** 0..1: how far down he is, t 0..1 through the stop. */
export const crouch=t=>ramp(t/.22)*ramp((1-t)/.22);

/** The dogs sit at a red light and while he picks up. */
export const dogsSit=sample=>!!sample.pickup||!!sample.crossing?.waiting&&!sample.crossing.green;

/** The bag: in his right hand from the moment he reaches the ground until it goes into the backpack. */
export function createPickup(T,party){
  const mesh=new T.Mesh(new T.SphereGeometry(5,8,6),new T.MeshStandardMaterial({color:0x2f4a37,roughness:.9}));
  mesh.name='pickup-bag';mesh.visible=false;mesh.scale.set(1,1.25,1);party.add(mesh);
  return {
    /** `play` for the avatar, or null. Target height is above his floor, as the avatar is posed. */
    play(sample,{x,z,heading}){
      if(!sample.pickup)return null;
      const weight=crouch(sample.pickup.t);
      if(!(weight>0))return null;
      return {bend:weight,reaches:[{side:'R',weight,style:'clip',
        target:new T.Vector3(x+Math.cos(heading)*45-Math.sin(heading)*12,4,z+Math.sin(heading)*45+Math.cos(heading)*12)}]};
    },
    bag(sample,hand,shown){
      const t=sample.pickup?.t;
      mesh.visible=shown&&t>.42&&t<.95;
      if(mesh.visible){mesh.position.set(hand.x,hand.y-7,hand.z);const k=ramp((.95-t)/.12);mesh.scale.set(k,1.25*k,k);}
    },
    hide(){mesh.visible=false;}
  };
}
