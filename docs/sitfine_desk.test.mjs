import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
test('typing and mouse keep the index near the working surface with level wrists', {skip}, async()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture),a=station('desk',model.furniture,nav,nav.spawn());
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  let key=Infinity,mouse=Infinity,levels=0,step=0;
  const prev=[null,null];
  for(let i=0;i<=600;i++){
    avatar.update({x:a.seat.x,z:a.seat.y,yaw:a.yaw,visible:true,dt:1/60,seated:true,seatOffset:a.seat.seatOffset,
      life:{...a,id:'desk',t:i/60,weight:Math.min(1,i/90),choreography:true}});
    for(const [j,side] of ['l','r'].entries()){
      const wrist=bone('palm'+side).getWorldPosition(v());
      if(prev[j])step=Math.max(step,wrist.distanceTo(prev[j]));
      prev[j]=wrist;
    }
    if(i<150)continue;
    const board=avatar.root.getObjectByName('life-keyboard'),m=avatar.root.getObjectByName('life-mouse');
    for(const side of ['l','r']){
      const tip=bone('fseg-'+side+'-0-c').getWorldPosition(v());
      const p=board.worldToLocal(tip.clone());
      if(Math.abs(p.x)<15&&Math.abs(p.z)<5.5)key=Math.min(key,Math.abs(p.y-1.6));
      const wrist=bone('palm'+side).getWorldPosition(v()),elbow=bone('lowerarm'+side).getWorldPosition(v());
      if(Math.abs(wrist.y-elbow.y)<8)levels++;
      if(side==='r'&&m){const q=m.worldToLocal(tip.clone());if(Math.abs(q.x)<4&&Math.abs(q.z)<6)mouse=Math.min(mouse,Math.abs(q.y-2.7));}
    }
  }
  assert.ok(step<=5,'wrist step '+step);
  assert.ok(key<2,'index joint distance '+key);
  assert.ok(mouse<1,'mouse distance '+mouse);
  assert.ok(levels>100,'level forearms '+levels);
});
