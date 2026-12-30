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
    b.setChaseTarget(dog.id,{x:480,y:400});
    let nearest=Infinity;
    for(let i=0;i<fps*3;i++){
      const p=b.update(1/fps).find(p=>p.id===dog.id);
      nearest=Math.min(nearest,Math.hypot(p.x-owner.x,p.y-owner.y));
    }
    assert.ok(nearest>=40,'closest centre distance '+nearest);
  }
});
