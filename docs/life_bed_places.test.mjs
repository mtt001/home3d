import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bedPlace} from './life_night.js';
import {makeDogBrain} from './dog_brain.js';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

test('night places remain planted through sitting, lying and waking',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=m.furniture.map(f=>({...f,visible:true})),bed=items.find(f=>f.category==='daybed');
  const nav=createNav(m,()=>items),brain=makeDogBrain(m,items,{seed:39,storage:null});
  for(const i of [0,1])assert.deepEqual(bedPlace(bed,i,true),bedPlace(bed,i,false));
  const stations=Object.fromEntries(['tv','read','pad','sleep','wake'].map(id=>[id,station(id,items,nav,nav.spawn())]));
  const tick=(id,t)=>{
    const st=stations[id];
    brain.setLivingRoom({life:true,tuckIn:true,needs:true,dogLife:true,dogPair:true,hour:22,
      owner:st.end,ownerActivity:{...(st.seat||st.end),yaw:st.yaw,id,itemId:st.itemId,t,weight:1},
      ownerScene:id,seatItemId:st.seat?st.itemId:null});
    return brain.update(1/30);
  };
  for(let n=0;n<600;n++)tick('sleep',n/30);
  const start=brain.poses.map(p=>[p.x,p.y]);
  for(const id of ['tv','read','pad','sleep','wake'])for(let n=0;n<120;n++){
    const poses=tick(id,n/30);
    poses.forEach((p,i)=>{
      assert.equal(p.sofa,'sleep',id+' dog '+i);
      assert.ok(Math.hypot(p.x-start[i][0],p.y-start[i][1])<.1);
    });
  }
});
