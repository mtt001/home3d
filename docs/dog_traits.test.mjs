import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {stepNeeds,desire,newNeeds,personality} from './dog_traits.js';
const load=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));

test('needs stay bounded and choose the strongest outlet over ten minutes',()=>{
  const m='狗-1',s='狗-2';
  assert.ok(personality(m).energy>personality(s).energy);
  assert.ok(personality(m).attachment<personality(s).attachment);
  for(const id of [m,s]){
    const n=newNeeds(id);
    for(let i=0;i<600;i++){
      stepNeeds(id,n,1,['chase','down','eat','sit'][Math.floor(i/150)],i>560);
      assert.ok(Object.values(n).every(v=>v>=0&&v<=1));
    }
    for(const k of Object.keys(n)){
      const levels={food:0,play:0,attention:0,rest:0,[k]:1};
      assert.equal(desire(id,levels),k);
      stepNeeds(id,levels,10,({food:'eat',play:'chase',rest:'down',attention:'sit'})[k],true);
      assert.ok(levels[k]<1);
    }
  }
});
test('both dogs route to food activities then settle at the desk',()=>{
  const m=load(),brain=makeDogBrain(m,m.furniture);
  for(const [id,x,y,kind,state] of [['cook',260,600,'beg','sit'],['eat',740,450,'beg','sit'],['desk',770,300,'desk','down']]){
    const owner={id,x,y,yaw:0};
    brain.setLivingRoom({life:true,needs:true,owner,ownerActivity:owner});
    const seen=new Set();
    for(let j=0;j<400;j++)for(const d of brain.update(.1)){
      if(d.activity===kind&&d.state===state&&Math.hypot(d.x-x,d.y-y)<145)seen.add(d.id);
    }
    assert.equal(seen.size,2,id);
    if(id==='cook')assert.ok(brain.poses.every(p=>p.y>528),'through the open slider into the kitchen');
  }
});
test('TV companion curls on a free cushion, never in the owner seat',()=>{
  const m=load(),brain=makeDogBrain(m,m.furniture);
  const owner={id:'tv',x:889,y:115,yaw:0,itemId:'客廳-2'};
  brain.setLivingRoom({life:true,needs:true,tv:true,owner,ownerActivity:owner,seatItemId:owner.itemId});
  let slept=false;
  for(let j=0;j<600;j++)for(const p of brain.update(.1))if(p.sofa==='sleep'){
    assert.ok(Math.hypot(p.x-owner.x,p.y-owner.y)>54);slept=true;
  }
  assert.ok(slept);
});
