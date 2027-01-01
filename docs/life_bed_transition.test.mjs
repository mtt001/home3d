import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {heldAtEdge,bedPlace} from './life_night.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
for(const activity of ['tv','read','pad'])test(`${activity} to sleep returns both dogs to their sleeping places`,()=>{
  const items=model.furniture.map(f=>({...f,visible:true})),nav=createNav(model,()=>items);
  const brain=makeDogBrain(model,items,{seed:39,storage:null});
  const bed=items.find(f=>f.category==='daybed'),dt=1/60;
  for(const id of [activity,'sleep']){
    const st=station(id,items,nav,nav.spawn());let t=id==='sleep'?0:5;
    for(let n=0;n<1800;n++){
      t=id==='sleep'?heldAtEdge(t,dt):t+dt;
      brain.setLivingRoom({life:true,tuckIn:true,needs:true,dogLife:true,dogPair:true,hour:22,
        owner:st.end,ownerActivity:{...(st.seat||st.end),yaw:st.yaw,id,itemId:st.itemId,t,weight:1},
        ownerScene:id,seatItemId:st.seat?st.itemId:null,tv:id==='tv'});
      brain.update(dt);
    }
    for(const [i,p] of brain.poses.entries()){
      const q=bedPlace(bed,i,id!=='sleep').seat;
      assert.equal(p.sofa,'sleep');
      assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<.1,`${i}: ${p.x},${p.y}`);
    }
  }
});

// The seated owner uses a different place. Check the actual sculpt on its way up and down.
const enabled=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
if(enabled){
  const probe=await import('../tools/dog_night_probe.mjs');
  const {dogs,loadSculpts}=await import('../tools/dog_descent_probe.mjs');
  const sc=await loadSculpts();
  for(const size of [0,1])for(const called of [false,true])
    test(`seated daybed contact, dog ${size}, called ${called}`,()=>{
      const r=probe.nightClearance(1,dogs[size],called,sc[size?'sara':'maji'],true);
      assert.ok(r.ascent&&r.descent&&r.supportUnder<=1&&r.bolsterGap>=-1&&r.chairDepth<=1,JSON.stringify(r));
    });
}

if(enabled){
  const probe=await import('../tools/dog_night_probe.mjs');
  const {dogs,loadSculpts}=await import('../tools/dog_descent_probe.mjs');
  const sc=await loadSculpts();
  for(const size of [0,1])for(const called of [false,true])
    test(`seated daybed motion, dog ${size}, called ${called}`,()=>{
      for(let seed=0;seed<4;seed++){
        const r=probe.nightMotion(1,dogs[size],called,seed,sc[size?'sara':'maji'],true);
        assert.ok(r.finished&&r.travel>30&&r.under<=1&&r.pawStep<=8&&r.bodyStep<=6,JSON.stringify(r));
        assert.ok(r.fore!==null&&r.hind!==null&&r.fore<r.hind,JSON.stringify(r));
      }
    });
}

if(enabled){
  const {commandScene}=await import('../tools/dog_night_probe.mjs');
  for(const hour of [21.5,5.9])for(const size of [0,1])
    test(`sofa request at hour ${hour}, dog ${size}`,()=>{
      for(let seed=1;seed<=8;seed++){
        const scene=commandScene(hour,seed);
        scene.run(1);
        const job=scene.brain.requestSofa('狗-'+(size+1));
        assert.ok(job);
        scene.run(40,()=>job.state!=='running');
        assert.equal(job.state,'done',JSON.stringify({hour,size,seed,reason:job.reason}));
      }
    });
}
