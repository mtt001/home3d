// A dog sent with a token and then held stays the sender's: playEnd(token) lets her go. With the
// real brain; the stand-ins elsewhere had hidden that playHold made a new hold of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createCare,IDS} from './dog_care.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const fresh=()=>{const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));brain.setLivingRoom({hour:10});brain.update(.1);return brain;};

test('send, hold with the same token, let go',()=>{
  const brain=fresh();
  for(const id of IDS){
    const token={},d=brain.poses.find(p=>p.id===id);
    assert.ok(brain.playMove(id,{x:d.x,y:d.y},90,token));
    assert.ok(brain.playHold(id,0,'sit',false,token));
    assert.ok(brain.ownsMove(token),'still the sender\'s');
    brain.playEnd(token);
    assert.ok(!brain.isPlaying(id),id+' let go');
  }
});

test('梳毛 and 擦腳 run to the end and leave neither dog held',()=>{
  for(const kind of ['brush','wipe']){
    const brain=fresh(),owner={x:905,y:560,yaw:0};
    let goal=null;
    const fpv={get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},ownerActivity:null,
      walkOwner(p){goal=p;return ()=>{goal=null;};},releaseOwner(){},setPlayActor(){}};
    const vec=()=>({x:0,y:0,z:0,set(){return this;},copy(){return this;}});
    const props={hang(){},tool(){},reset(){},place(){},hookPoint:o=>o,basketPoint:o=>o};
    const care=createCare({fpv,brain:()=>brain,groups:new Map(),resume(){},hour:()=>10,T:{Vector3:function(){return vec();}}},props);
    const ticket={state:'running',progress(){},done(){this.state='done';},fail(why){this.state='fail';this.why=why;},cancel(){this.state='cancel';}};
    assert.ok(!care.start(kind,{dogs:IDS,ticket}));
    for(let i=0;i<2400&&care.active;i++){
      brain.update(.1);
      if(goal){Object.assign(owner,goal);goal=null;}
      care.tick(.1);
    }
    assert.equal(care.active,false,kind+' over');
    assert.equal(ticket.state,'done',ticket.why);
    for(const id of IDS)assert.ok(!brain.isPlaying(id),kind+': '+id+' left held');
  }
});
