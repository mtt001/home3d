import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
import {makeDogRig} from '../docs/dog_rig.js';

function open(overrides={}){
  const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const b=makeDogBrain(model,model.furniture);
  const room={hour:10,life:true,dogLife:true,dogPair:true,needs:true,...overrides};
  b.exploreLounge();b.setLivingRoom(room);
  return {b,room,model};
}
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const paired=p=>p.activity?.startsWith('pair');
test('4C opening · greet, exchange the lead and settle together without a teleport',()=>{
  for(const dt of [1/60,.05,.1]){
    const {b}=open(),seen=new Set(),leaders=new Set();
    let last,rest=0;
    for(let t=0;t<41;t+=dt){
      const p=b.update(dt);
      if(paired(p[0])){
        assert.ok(paired(p[1]));
        assert.ok(distance(...p)>=31);
        if(p.every(q=>q.state==='down'))rest+=dt;
        for(const [i,q] of p.entries()){
          seen.add(q.activity);
          if(q.role==='lead')leaders.add(q.id);
          assert.ok(distance(q,b.playPoint(q))<=14.15);
          assert.ok(distance(q,last[i])<=dt*115+.001);
          assert.ok(Math.abs(delta(q.heading,last[i].heading))<=dt*5.4+.001);
          assert.ok(Math.abs(delta(q.phase,last[i].phase)-distance(q,last[i])*2*Math.PI/35)<.001);
        }
      }
      last=p.map(q=>({...q}));
    }
    assert.deepEqual([...seen],['pairMeet','pairSniff','pairBow','pairChase','pairSwitch','pairRest']);
    assert.deepEqual([...leaders],['狗-1','狗-2']);
    assert.ok(rest>9&&!last.some(paired));
  }
});
test('interactions yield to recall, meals, an owner stepping in and a room rebuild',()=>{
  for(const mode of ['recall','meal','owner','busy','rebuild','guide']){
    const {b,model,room}=open();
    for(let i=0;i<160;i++)b.update(.1);
    const p=b.poses[0];
    assert.equal(p.activity,'pairChase');
    if(mode==='recall')assert.ok(b.playHold(p.id,0,'sit'));
    if(mode==='meal')b.setRoutine(new Date('2026-12-20T18:05:00+08:00'));
    if(mode==='owner')room.owner={x:780,y:320};
    if(mode==='busy')room.busy=true;
    if(mode==='rebuild')b.rebuild(model.furniture);
    if(mode==='guide')b.setGuideRoute(p.id,[p,{x:780,y:300}]);
    assert.ok(!b.update(.05).some(paired),mode);
    if(mode==='recall')assert.equal(b.poses[0].state,'sit');
    if(mode==='guide')assert.ok(b.guiding);
  }
});
test('toggle, rain and moved furniture keep the chase lane unavailable',()=>{
  for(const setting of [{dogPair:false},{raining:true},{obstacle:true}]){
    const {b,model}=open(setting);
    if(setting.obstacle){
      model.furniture.push({id:'test-chair',category:'chair',x:860,y:320,w:42,d:40,h:72});
      b.rebuild(model.furniture);b.exploreLounge();
    }
    for(let i=0;i<280;i++)assert.ok(!b.update(.1).some(paired));
  }
});
const three=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
test('both muzzles approach without intersecting and the sniffing motion releases',{skip:!three},async()=>{
  const T=await import(three),{b,model}=open();
  const rigs=model.furniture.filter(f=>f.category==='dog').map(f=>makeDogRig(T,f));
  const gaps=[];
  for(let frame=0;frame<680;frame++){
    const p=b.update(1/60);
    const noses=p.map((q,i)=>{
      const r=rigs[i];
      r.update(1/60,{...q,viewTarget:q.focus&&{x:q.focus.x,z:q.focus.y}});
      return r.root.getObjectByName('head').localToWorld(new T.Vector3(i?19.19:18.79,i?3:1.5,0));
    });
    if(p[0].activity==='pairSniff')gaps.push(noses[0].distanceTo(noses[1]));
  }
  assert.ok(gaps.length>180);
  assert.ok(Math.min(...gaps)>.2&&Math.min(...gaps)<4,Math.min(...gaps));
  assert.ok(Math.max(...gaps)-Math.min(...gaps)>1.2);
});

import {createDogPlay} from '../docs/dog_play.js';
import {windowFan} from '../docs/living_finish.js';
test('opening with automatic ball invitations reaches both naps, then accepts explicit commands',()=>{
  const {b,model}=open(),game=createDogPlay();
  b.rebuild([...model.furniture,windowFan]);b.exploreLounge();
  for(let i=0;i<32*30;i++){
    b.update(1/30);
    game.tick(1/30,b,null,true);
    assert.equal(game.phase,'');
  }
  assert.ok(b.pairing&&b.poses.every(p=>p.state==='down'));
  assert.ok(game.start(b,null,'pet'));
  assert.ok(!b.update(.05).some(paired));
  assert.ok(!b.pairing);
});
