import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

// Start measuring at the TV transition, including the first approach.
for(const seed of [38,55,68,73,87])test('TV passage stays clear, seed '+seed,()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(model,model.furniture,{seed});
  const sofa={x:810,y:180,yaw:-Math.PI/2,id:'tv',itemId:'客廳-2'};
  brain.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,hour:12,owner:{x:780,y:330}});
  for(let i=0;i<(5+seed)*10;i++)brain.update(.1);
  brain.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tv:true,hour:12,
    owner:sofa,ownerActivity:sofa,seatItemId:sofa.itemId});
  let close=0,longest=0;const onCushion=new Set();
  for(let i=0;i<6000;i++){
    brain.update(.05);
    const [a,b]=brain.poses;
    close=Math.hypot(a.x-b.x,a.y-b.y)<25?close+1:0;
    longest=Math.max(longest,close);
    for(const p of brain.poses)if(['sleep','watch'].includes(p.sofa))onCushion.add(p.id);
  }
  assert.ok(longest<=10,'close for '+longest*.05+' seconds');
  assert.equal(onCushion.size,2,'both dogs get a turn');
});

test('an immediate pet lets the other dog step away from an overlap',()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(model,model.furniture);
  const [first,other]=brain.getDogItems();
  const p=brain.playPoint({x:680,y:240}),q=brain.playPoint({x:700,y:240});
  assert.ok(p&&q);
  Object.assign(first,p);Object.assign(other,q);
  const owner={x:640,y:240};
  brain.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,hour:12,owner});
  assert.ok(brain.playHold(first.id,0,'sit'));
  brain.setSocialScene(owner,first.id);
  let run=0,longest=0;
  for(let i=0;i<500;i++){
    brain.update(.05);
    const [a,b]=brain.poses;
    run=Math.hypot(a.x-b.x,a.y-b.y)<25?run+1:0;
    longest=Math.max(longest,run);
  }
  assert.ok(longest<=10,'close for '+longest*.05+' seconds');
});
