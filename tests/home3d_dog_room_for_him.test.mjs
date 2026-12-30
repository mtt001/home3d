// He stands in the room for ten minutes. The dogs used to walk straight through him (38 times in 80 minutes, live until 12/30);
// a first repair kept them clear of him but walking round him without rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';

const model=readFileSync(new URL('../docs/model.json',import.meta.url),'utf8');
const gap=(p,o)=>{let best=1e9;for(let u=-19;u<=19;u+=9.5)best=Math.min(best,Math.hypot(p.x+u*Math.cos(p.heading)-o.x,p.y+u*Math.sin(p.heading)-o.y));return best;};
test('the dogs walk round him where he stands, and still get their rest',()=>{
  const dt=1/30;let through=0,walking=0,time=0,longest=0;
  for(const [x,y] of [[700,340],[780,330],[300,450]])for(let seed=0;seed<4;seed++){
    const m=JSON.parse(model),brain=makeDogBrain(m,m.furniture,{seed}),owner={x,y,yaw:0};
    const room={hour:14,life:true,needs:true,dogLife:true,dogPair:true,owner,ownerPath:null};
    brain.setLivingRoom(room);
    const run=[0,0],inside=[true,true];
    for(let i=0;i<300/dt;i++){
      brain.update(dt).forEach((p,k)=>{
        const moves=p.speed>1&&!p.sofa,touch=!p.sofa&&!(p.elevation>2)&&gap(p,owner)<18;
        time+=dt;if(moves)walking+=dt;
        run[k]=moves?run[k]+dt:0;longest=Math.max(longest,run[k]);
        if(moves&&touch&&!inside[k])through++;
        inside[k]=touch;
      });
    }
  }
  assert.ok(through<=3,through+' walks through him in an hour');
  assert.ok(walking/time<.33,`on their feet ${(100*walking/time).toFixed(0)} % of the time`);
  assert.ok(longest<40,`one walk of ${longest.toFixed(0)} s`);
});

test('at night a dog asleep on the floor gets up no more often when he stops beside it',()=>{
  const dt=1/30;
  const night=beside=>{
    let naps=0,up=0;
    for(let seed=0;seed<8;seed++){
      const m=JSON.parse(model);m.furniture=m.furniture.filter(f=>!/沙發|床/.test(f.name||''));
      const brain=makeDogBrain(m,m.furniture,{seed});
      const room={hour:23,life:true,needs:true,dogLife:true,dogPair:true,owner:{x:300,y:450,yaw:0},ownerPath:null};
      brain.setLivingRoom(room);
      for(let i=0;i<90/dt;i++)brain.update(dt);
      const k=brain.poses.findIndex(p=>['down','rest','sleep'].includes(p.state)&&!p.sofa&&!(p.elevation>2));if(k<0)continue;
      naps++;if(beside)room.owner={x:brain.poses[k].x+12,y:brain.poses[k].y,yaw:0};
      let woke=false;for(let i=0;i<3/dt;i++)if(brain.update(dt)[k].state==='walk')woke=true;
      if(woke)up++;
    }
    return {naps,up};
  };
  const near=night(true),far=night(false);
  assert.ok(near.naps>=3,near.naps+' asleep on the floor');
  assert.ok(near.up<=far.up,`${near.up} of ${near.naps} got up beside him, ${far.up} by themselves`);
});
