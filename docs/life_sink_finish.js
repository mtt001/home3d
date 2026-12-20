// After both dinner plates are drained, rinse and park the sponge, then
// close the mixer. Direct wash previews keep the independent 14 s loop.
import {smooth, pulse} from './life_story.js';
import {loadPlates} from './life_plates.js';

export const finishEnabled = loadPlates && new URLSearchParams(globalThis.location?.search).get('lifeFinish') !== 'off';
const mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const rest=[29,39,86];
const lever=k=>{
  const a=(1+k)*Math.PI/4;
  return [29,60-Math.sqrt(72)*Math.sin(a),93+Math.sqrt(72)*Math.cos(a)];
};

export function sinkFinish(pose,points){
  if(!finishEnabled||!pose.washBowl||pose.t<42.55)return null;
  const t=pose.t-42.55;
  const rinse=smooth(t/.95), put=smooth((t-2.05)/1.35);
  const release=smooth((t-3.4)/.22), reach=smooth((t-3.75)/1.1);
  const off=smooth((t-5)/.55), relax=smooth((t-5.65)/1.05);
  const squeeze=pulse(t,1,1.95,.36);
  const hand=mix(mix(points[1],[1,60,96],rinse),rest,put);
  hand[2]+=5*Math.sin(Math.PI*put);
  const aim=mix(hand,lever(off),reach);
  aim[2]+=7*Math.sin(Math.PI*reach)+12*Math.sin(Math.PI*relax);
  const lean=.55*rinse*(1-.45*put+.45*reach)*(1-relax);
  return {aim,lean,off,release,rest,squeeze,flow:rinse*(1-off),
    right:1-relax,left:1-rinse,grip:(1-release)*.64+.26*reach*(1-off)};
}
