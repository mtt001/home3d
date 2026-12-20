import { porcelainBowl } from './life_porcelain.js';
import { steamedRice } from './life_rice.js';
// One bowl, shared by the dinner and sink prop groups. Coordinates are in
// the avatar frame (right, forward, height), centimetres.
import { drainPose, dryDishes } from './life_drain.js';
import { smooth, pulse } from './life_story.js';

export const carryDinner = new URLSearchParams(globalThis.location?.search).get('lifeCarry') !== 'off';

export function dinnerBowl(T, left, mesh, cup) {
  const profile = [[0,-4.5],[4,-4.5],[4.2,-4],[6.5,-1],[7.9,3],[8,4.3],[7.8,4.5],
    [7.4,4.5],[7.2,3],[5.9,-.6],[3.6,-3.5],[0,-3.5]];
  const bowl = porcelainBowl(T, left, mesh) || mesh(left,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),24),0xfff3dc,5,0,0);
  bowl.name='life-dinner-bowl';
  const rice=steamedRice(T,bowl,mesh) || cup(bowl,0xeac78d,0,4.2,0,7,.3);
  rice.material.transparent=true;
  return { bowl, rice, left };
}

// Preserve the release before reaching back. The hand closes on the rim
// before the seated root starts moving sideways off the chair.
export function bowlMotion(pose,points) {
  if (pose.carryTime != null) {
    const t=pose.carryTime;
    const rise=smooth((t-1.16)/.72);
    const back=smooth((t-.81)/.26);
    return {
      aim:[-12,20+9*rise,82+30*rise+3*Math.sin(Math.PI*rise)],
      reach:pose.weight+(1-pose.weight)*back,
      grip:smooth((t-.97)/.18),
      hold:smooth((t-1.07)/.10),
      food:1-smooth(t/.57),
      opacity:1
    };
  }
  if (!pose.washBowl || pose.t>=(dryDishes?14.7:13.6)) return null;
  const t=pose.t, sink=smooth(t/1.25), scrub=pulse(t,1.4,11.8,.8);
  const drain=pulse(t,11.7,13.6,.6);
  const x=-12+7*sink, f=29+31*sink-10*drain, h=112-18*sink+4*drain;
  const finish=dryDishes?0:smooth(t-12.6);
  const release=pose.releasing?pose.weight:1;
  const blend=(v,side)=>v.map((value,i)=>value+(points[side][i]-value)*finish);
  const rinse={
    lean:.54*sink*(1-finish), aim:blend([x,f,h],0), reach:release, grip:release, hold:1, food:0,
    sponge:blend([x+5+3*Math.sin(t*4),f-4+1.5*Math.cos(t*4),h+8-4*scrub+7*drain],1),
    tilt:.18*scrub*Math.sin(t*2)+1.2*drain,
    opacity:release*(dryDishes?1:1-smooth((t-12.9)/.7))
  };
  return dryDishes&&t>=12.3?drainPose(pose,points,rinse):rinse;
}
