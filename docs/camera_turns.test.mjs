import test from 'node:test';
import assert from 'node:assert/strict';
import {createTurns} from './camera_turns.js';

function setup(){
  const scene={head:{x:0,y:118,z:-8},lap:{x:0,z:0,fx:0,fz:1},
    dogs:[{x:-30,y:30,z:40},{x:40,y:30,z:45}]};
  const shot={eye:{x:0,y:150,z:-300},aim:{x:0,y:100,z:0}};
  const frame=(e,a)=>{Object.assign(a,scene.head);return a;};
  const place=(e,a,p)=>Math.abs(p.x)>200&&Math.hypot(e.x,e.z)<310?2:0;
  const turns=createTurns({place,frame,hidden:()=>false,inside:()=>true,trunk:[],EDGE:.86});
  let since=0;
  const run=seconds=>{
    let cuts=0;
    for(let i=0;i<seconds*30;i++){
      since+=1/30;
      const r=turns.step(1/30,{scene,solid:[],shot,since,free:true});
      if(r!==1){cuts++;Object.assign(shot.eye,r.eye);Object.assign(shot.aim,r.aim);since=0;}
    }
    return cuts;
  };
  return {scene,shot,turns,run};
}
test('seated front is held with both dogs and only searches wide after eight seconds lost',()=>{
  const {scene,run}=setup();
  assert.equal(run(5),1);
  assert.equal(run(20),0);
  scene.dogs[0].x=300;
  assert.equal(run(7),0);
  assert.equal(run(5),1);
  scene.dogs[0].x=-30;
  assert.equal(run(15),1);
});
test('a settled front view glides without cutting after forty seconds',()=>{
  const {shot,run}=setup();
  run(5);
  const before={...shot.eye};
  assert.equal(run(41),0);
  assert.notDeepEqual(shot.eye,before);
});
