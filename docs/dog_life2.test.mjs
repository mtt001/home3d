import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

function setup(){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  return makeDogBrain(m,m.furniture);
}

test('door sound starts a welcome approach and greeting',()=>{
  const b=setup();
  b.setLivingRoom({hour:10,life:true,busy:false,doorSound:false});
  b.setLivingRoom({hour:10,life:true,busy:false,doorSound:true});
  let welcomed=false;
  for(let i=0;i<40;i++)welcomed ||= b.update(.05).some(p=>p.activity==='welcome');
  assert.ok(welcomed,'a dog should welcome within two seconds');
});

test('busy cancels a pending welcome',()=>{
  const b=setup();
  b.setLivingRoom({hour:10,life:true,busy:false,doorSound:false});
  b.setLivingRoom({hour:10,life:true,busy:false,doorSound:true});
  assert.ok(b.update(.05).some(p=>p.activity==='welcome'));
  b.setLivingRoom({hour:10,life:true,busy:true,doorSound:true});
  for(let i=0;i<40;i++)assert.ok(!b.update(.05).some(p=>p.activity==='welcome'));
});

test('the 18:00 Taipei meal routine prevents a welcome',()=>{
  const b=setup();
  b.setRoutine(new Date('2026-12-17T18:00:00+08:00'));
  b.setLivingRoom({hour:18,life:true,busy:false,doorSound:false});
  b.setLivingRoom({hour:18,life:true,busy:false,doorSound:true});
  for(let i=0;i<40;i++)assert.ok(!b.update(.05).some(p=>p.activity==='welcome'));
});

test('seeded household exercise reaches the entry, looks outside and interacts',()=>{
  const b=setup(),seen=new Set();
  b.setLivingRoom({hour:10,life:true,doorSound:true});
  for(let i=0;i<18000;i++)for(const pose of b.update(.1)){
    if(pose.speed>0)continue;
    // On the way there she may stop for the other dog (half of all seeds): only the place itself counts.
    if(pose.activity==='welcome'&&!(pose.x>800&&pose.y>500)||pose.activity==='window'&&!(pose.y<200))continue;
    seen.add(pose.activity);
  }
  for(const kind of ['welcome','groom','window','scratch','shake','stretch'])assert.ok(seen.has(kind),kind);
});
test('guide path takes precedence over welcome',()=>{
  const b=setup();
  b.setLivingRoom({hour:10,life:true,doorSound:true});
  const dog=b.update(.05).find(p=>p.activity==='welcome');
  b.setGuideRoute(dog.id,[{x:dog.x,y:dog.y},{x:dog.x+30,y:dog.y}],30);
  assert.ok(b.update(.1).every(p=>!p.activity));
  assert.equal(b.guiding,true);
});
test('before bedtime a free dog settles near its owner',()=>{
  const owner={x:470,y:530};
  // At 20:00 the sofa and the follow cue race by a fraction of a second, so one
  // start time proves nothing: take three.
  const follows=start=>{
    const b=setup();
    for(let i=0;i<start;i++)b.update(.1);
    b.setLivingRoom({life:true,hour:20,owner}); // 21:00 is bedtime on the sofa (owner 12/21)
    for(let i=0;i<1200;i++){
      if(b.update(.1).some(p=>p.activity==='follow'&&p.state==='down'&&Math.hypot(p.x-owner.x,p.y-owner.y)<125))return true;
    }
    return false;
  };
  assert.ok([0,300,600].some(follows),'expected bedtime follow');
});
