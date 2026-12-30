import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

test('company and follow reach a stationary person',()=>{
  const raw=readFileSync(new URL('./model.json',import.meta.url),'utf8');
  for(const kind of ['company','follow']){
    const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed:kind==='follow'?24:0});
    const owner={x:560,y:400,yaw:0};
    b.setLivingRoom({hour:20.2,life:true,needs:true,dogLife:true,dogPair:true,owner});
    let id=null,start=0,arrived=false;
    for(let i=0;i<4000&&!arrived;i++)for(const p of b.update(.1)){
      if(id===null&&p.activity===kind&&p.state==='walk'){id=p.id;start=i;}
      if(p.id===id&&p.activity===kind&&['sit','down','stand'].includes(p.state)&&i-start<=250)arrived=true;
    }
    assert.ok(arrived,kind+' arrives within 25 seconds');
  }
});

test('a dog squeezing past the parked owner walks slowly',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture,{seed:2}),owner={x:398,y:470,yaw:2};
  b.setLivingRoom({hour:18.1,life:true,needs:true,dogLife:true,dogPair:true,owner});
  b.setRoutine(new Date('2026-12-30T18:05:00+08:00'));
  const stopped=new Map();let checked=0;
  for(let i=0;i<1800;i++)for(const p of b.update(1/30)){
    const near=Math.hypot(p.x-owner.x,p.y-owner.y)<80;
    const n=stopped.get(p.id)||0;
    if(near&&p.state==='walk'&&Math.abs(p.speed-18)<.001)checked++;
    stopped.set(p.id,near&&p.speed<1?n+1:0);
  }
  assert.ok(checked>=3,'a slow passage holds the 18 cm/s cap');
});
