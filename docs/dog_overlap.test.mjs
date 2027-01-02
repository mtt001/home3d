import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
// Owner: the dogs must not pass through each other. Two afternoon hours on their own, several seeds.
const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const DISCS=[[-13,12],[0,12],[11,11],[21,10],[28,7],[32,3]];   // body, neck and head along the heading
function depth(a,b){
  if(Math.abs((a.elevation||0)-(b.elevation||0))>20||Math.hypot(a.x-b.x,a.y-b.y)>85)return 0;
  let d=0;
  for(const [s,r] of DISCS)for(const [t,w] of DISCS)d=Math.max(d,r+w-Math.hypot(
    a.x+s*Math.cos(a.heading)-b.x-t*Math.cos(b.heading),a.y+s*Math.sin(a.heading)-b.y-t*Math.sin(b.heading)));
  return d;
}
test('the two dogs hardly ever stand or walk in one another',()=>{
  let deep=0;
  for(const seed of [1,2,3,4,5,6]){
    const m=model(),b=makeDogBrain(m,m.furniture,{seed,storage:null});
    b.setLivingRoom({hour:14,life:true,dogLife:true,dogPair:true,needs:b.needs,tv:false});
    for(let i=0;i<72000;i++){
      const [a,c]=b.update(.1);
      if(['groom','relax'].includes(a.activity)||['groom','relax'].includes(c.activity))continue;   // friendly noses touch
      if(depth(a,c)>15)deep+=.1;
    }
  }
  // 39 s before they turned back or asked for room, 6.5 s after.
  assert.ok(deep<15,deep.toFixed(1)+' s deeper than 15 cm in 12 hours');
});
