import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRASH_BIN} from './fpv_nav.js';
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

for(const mode of ['tv','call'])test('TV seat change does not hold a walking dog, '+mode,()=>{
  const seed=mode==='tv'?117:24;
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  // These two seeds once held a dog up, on a floor without the later rubbish bin: replay that floor.
  TRASH_BIN.visible=false;
  const b=makeDogBrain(model,model.furniture,{seed});
  delete TRASH_BIN.visible;
  const sofa={x:810,y:180,yaw:-Math.PI/2,id:'tv',itemId:'客廳-2'};
  const base={life:true,needs:true,dogLife:true,dogPair:true,hour:12};
  b.setLivingRoom({...base,owner:{x:780,y:330}});
  for(let i=0;i<20*(5+seed*3);i++)b.update(.05);
  b.setLivingRoom({...base,tv:true,owner:sofa,ownerActivity:sofa,seatItemId:sofa.itemId});
  if(mode==='call'){
    for(let i=0;i<20*(15+seed%7*9);i++)b.update(.05);
    const id=seed%2?'狗-1':'狗-2',token={come:true};
    assert.ok(b.playMove(id,b.playPoint({x:755,y:180}),95,token));
    for(let i=0;i<600&&!b.poses.find(p=>p.id===id).playArrived;i++)b.update(.05);
    const sat=b.playTrick(id,'sit');
    for(let i=0;i<180;i++)b.update(.05);
    b.playEnd(sat||token);
  }
  const stopped=[0,0];
  for(let i=0;i<8000;i++){
    b.update(.05);
    b.poses.forEach((p,j)=>{
      stopped[j]=p.bound&&!p.sofa&&p.speed<1&&['stand','walk'].includes(p.state)?stopped[j]+1:0;
      assert.ok(stopped[j]<=200,'held up over 10 seconds');
    });
  }
});
