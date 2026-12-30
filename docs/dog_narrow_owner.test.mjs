import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=process.env.HOME3D_TEST_ROOT||fileURLToPath(new URL('..',import.meta.url)).replace(/\/$/,'');
const {makeDogBrain}=await import(root+'/docs/dog_brain.js');
const raw=readFileSync(root+'/docs/model.json','utf8');
test('a straight chase waits short of a person in the corridor',()=>{
  for(const fps of [30,60]){
    const m=JSON.parse(raw),dog=m.furniture.find(f=>f.id==='狗-1');
    Object.assign(dog,{x:620,y:400,angle:Math.PI});
    const b=makeDogBrain(m,m.furniture,{seed:4});
    const owner={x:560,y:400,yaw:Math.PI/2};
    b.setLivingRoom({hour:14,owner});
    b.setChaseTarget(dog.id,{x:560,y:400});
    let nearest=Infinity;
    for(let i=0;i<fps*3;i++){
      const p=b.update(1/fps).find(p=>p.id===dog.id);
      nearest=Math.min(nearest,Math.hypot(p.x-owner.x,p.y-owner.y));
    }
    assert.ok(nearest>=40,'closest centre distance '+nearest);
  }
});

test('the first daytime nap is not interrupted by making room',()=>{
  const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed:4});
  b.setRoutine(new Date('2026-12-30T13:00:00+08:00'));
  for(let i=0;i<600&&!b.poses.some(p=>p.state==='down'&&!p.sofa);i++)b.update(.1);
  const sleeper=b.poses.find(p=>p.state==='down'&&!p.sofa);
  assert.ok(sleeper,'a floor nap has started');
  const owner={x:sleeper.x,y:sleeper.y,yaw:0};
  b.setLivingRoom({hour:13,owner});
  const id=sleeper.id;
  for(let i=0;i<10;i++){
    const p=b.update(.1).find(d=>d.id===id);
    assert.equal(p.state,'down');
  }
});
