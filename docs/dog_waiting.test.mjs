import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {household} from './dog_life.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));

test('beside him at the desk neither dog holds still for long, and they take turns',()=>{
  const brain=makeDogBrain(model,structuredClone(model.furniture));
  const him={x:700,y:590,yaw:3.14},DT=1/10;
  const last=[null,null],since=[0,0],longest=[0,0],did=[new Set(),new Set()];let together=0;
  for(let i=0;i<9000;i++){
    brain.setLivingRoom({life:true,dogLife:true,hour:9,needs:true,owner:him,ownerActivity:{id:'desk',itemId:'書桌-1',...him}});
    const poses=brain.update(DT);
    if(i<600)continue;
    poses.forEach((p,k)=>{
      const key=p.state+'/'+p.activity;
      if(key!==last[k]){last[k]=key;since[k]=i;}
      if(p.activity!=='nest')longest[k]=Math.max(longest[k],(i-since[k])*DT);
      if(p.activity&&p.activity!=='desk'&&p.activity!=='nest')did[k].add(p.activity);
    });
    const small=p=>['stretch','lick','yawn','scratch','belly'].includes(p.activity);
    if(small(poses[0])&&small(poses[1]))together++;
  }
  for(const k of [0,1]){
    assert.ok(longest[k]<150,'dog '+k+' still for '+longest[k]);
    assert.ok(did[k].size>=2,[...did[k]].join());
  }
  assert.ok(together*DT<8,'together '+together*DT);
});

test('a nap begun beside him turns round and lies down instead of standing on', () => {
  for (const id of ['desk','cook']) {
    const dog={index:0,clock:20,item:{id:'狗-1',x:300,y:300,angle:0},path:[],state:'stand',nextAction:'life',until:80,
      life:{kind:'nest',nap:true,heading:0,start:10},random:()=>.5};
    const home=household({openings:[]},[dog],p=>p,()=>true,()=>null);
    const him={x:400,y:400,yaw:0};
    home.tick({life:true,dogLife:true,hour:9,needs:true,owner:him,ownerActivity:{id,...him}});
    assert.equal(dog.state,'down',id);
  }
});
