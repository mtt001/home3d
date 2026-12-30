import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCare,IDS,KNEEL} from '../docs/dog_care.js';
import {makeDogBrain} from '../docs/dog_brain.js';
test('walk-home feeding does not use up the scheduled meal',()=>{
  const m=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const brain=makeDogBrain(m,m.furniture.map(f=>({...f})));brain.setLivingRoom({hour:7});
  brain.setRoutine(new Date('2026-12-24T07:10:00+08:00'));
  brain.update(.1);
  const owner={...KNEEL,yaw:0};let goal=null;
  const fpv={get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},walkOwner(p){goal=p;return ()=>{goal=null;};},
    stopOwner(){},setPlayActor(){}};
  const care=createCare({fpv,brain:()=>brain,groups:new Map()});
  assert.equal(care.start('home',{resume:false,wet:true,greet:true}),'');
  const drank=new Set();
  for(let i=0;i<1500&&care.active;i++){
    brain.update(.1);if(goal){Object.assign(owner,goal);goal=null;}care.tick(.1);
    if(care.stepId==='feed')for(const d of brain.poses)if(d.state==='eat')drank.add(d.id);
  }
  assert.ok(!care.active&&drank.size,'they never got to the bowls');
  // Away from the bowls and let go: a dog still owed her meal turns straight back for it.
  brain.setRoutine(new Date('2026-12-24T07:12:00+08:00'));
  IDS.forEach((id,i)=>assert.ok(brain.playMove(id,{x:760+i*70,y:250},120,{})));
  for(let i=0;i<300&&!brain.poses.every(d=>d.playArrived);i++)brain.update(.1);
  brain.playEnd();
  const fed=new Set();
  for(let i=0;i<250;i++){brain.update(.1);for(const d of brain.poses)if(d.state==='eat')fed.add(d.id);}
  assert.deepEqual([...fed].sort(),IDS,'a dog was counted as fed by drinking');
});

