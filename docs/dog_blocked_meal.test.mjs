import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

test('a blocked bowl stays quiet and is served after the person leaves',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture,{seed:4});
  const id=b.poses[0].id,slot=b.bowlFor(id).point;
  const owner={x:slot.x,y:slot.y,yaw:0};
  b.setLivingRoom({hour:7,owner});
  b.setRoutine(new Date('2026-12-30T07:00:00+08:00'));
  let quiet=0;
  for(let i=0;i<6000;i++){
    const p=b.update(.1).find(p=>p.id===id);
    assert.notEqual(p.state,'eat');
    if(i>1000&&p.speed<1)quiet++;
  }
  assert.ok(quiet>4000,'waits without repeated walking');
  owner.x+=200;owner.y+=200;
  let ate=false;
  for(let i=0;i<50;i++)if(b.update(.1).find(p=>p.id===id).state==='eat')ate=true;
  assert.ok(ate,'meal resumes within five seconds');
});

test('a blocked sofa approach never launches from the waiting spot',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture,{seed:4});
  const id=b.poses[0].id,owner={x:745,y:240,yaw:0};
  b.setLivingRoom({hour:14,life:true,needs:true,owner});
  b.requestSofa(id);
  let prev={...b.poses[0]};
  for(let i=0;i<2000;i++){
    const p=b.update(.05).find(p=>p.id===id);
    assert.ok(Math.hypot(p.x-prev.x,p.y-prev.y)<150,'no distant launch');
    if(p.sofa==='jump'&&p.surface&&p.bound)
      assert.ok(Math.hypot(p.surface.x-p.bound.x,p.surface.y-p.bound.y)<=150,'takeoff near seat');
    prev={...p};
  }
});
