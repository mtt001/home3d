import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('floor stances and trimmed exits cannot use an isolated component',()=>{
  const items=applyKitchenPhoto(model.furniture.map(f=>({...f,visible:true})));
  const brain=makeDogBrain(model,items,{seed:39,storage:null});
  for(const [x,y] of [[820,140],[800,160],[820,160],[820,180],[790,174]])
    assert.equal(brain.clearFloor(x,y),false,`isolated floor ${x},${y}`);
  const p=brain.playPoint({x:790,y:174});
  assert.ok(p&&brain.clearFloor(p.x,p.y));
  assert.ok(brain.clearFloor(760,200));
});

test('night recall can use a sleeper’s former takeoff without sharing its place',()=>{
  const random=Math.random;let s=7932;
  Math.random=()=>(s=s*16807%2147483647)/2147483647;
  try{
    const b=makeDogBrain(model,model.furniture,{seed:1,storage:null}),dt=1/30;
    let job,done=false;
    for(let i=0;i<30*30;i++){
      b.setLivingRoom({hour:22,tuckIn:true,life:true,dogLife:true,dogPair:true,
        needs:b.needs,tv:false,awake:false,ownerActivity:null,owner:null});
      if(i===60)b.playMove('狗-1',{x:820,y:300},110);
      if(i===390){b.playEnd();job=b.requestSofa('狗-1');}
      const [a,c]=b.update(dt);
      if(a.sofa==='sleep'&&c.sofa==='sleep'){
        assert.ok(Math.hypot(a.x-c.x,a.y-c.y)>=50);
      }
      if(job?.state==='done'){done=true;break;}
    }
    assert.ok(done,'the recalled dog reaches its own connected place');
  }finally{Math.random=random;}
});
