import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadFigure} from '../tools/figure_fixture.mjs';
import {station,STAND_F} from './owner_life.js';
import {seatPose} from './fpv_seats.js';
import {createNav} from './fpv_nav.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
for(const figure of ['B','real'])test(figure+' hip, knee and ankle through both seat transitions at 60 Hz',{skip},async t=>{
  const {avatar,bone,THREE:T}=await loadFigure(figure);
  const joints=['l','r'].flatMap(side=>['upperleg','lowerleg','foot'].map(n=>bone(n+side)));
  const sample=()=>joints.map(b=>b.getWorldPosition(new T.Vector3()));
  for(const id of ['direct','tv','desk','eat','daybed','armchair']){
    const spot=['tv','desk','eat'].includes(id)?station(id,model.furniture,nav,nav.spawn()):null;
    const seat=spot?.seat??(id==='direct'?{yaw:0,seatOffset:0}:seatPose(model.furniture.find(x=>x.category===id)));
    const yaw=seat.yaw,dt=1/60;
    const footing=id==='direct'?null:{yaw,x:Math.sin(yaw)*STAND_F,z:-Math.cos(yaw)*STAND_F,key:id,k:1};
    avatar.hide();
    const step=(seated,frame)=>{
      const life=spot&&seated?{...spot,id,weight:1,t:frame*dt,choreography:true}:null;
      avatar.update({visible:true,x:seated?0:footing?.x??0,z:seated?0:footing?.z??0,yaw,dt,seated,
        seatOffset:seat.seatOffset,seatArms:seat.arms,life,footing});
    };
    for(let i=0;i<120;i++)step(false,i);
    let prev=sample();
    const axes=[1,4].map(j=>joints[j].worldToLocal(prev[j+1].clone()).normalize());
    for(const seated of [true,false]){
      const start=prev,peak=[0,0,0];
      let slip=0;
      const duration=seated?(id==='eat'?48:54):66;
      for(let f=0;f<duration;f++){
        step(seated,f);
        const now=sample();
        for(let j=0;j<6;j++){
          peak[j%3]=Math.max(peak[j%3],now[j].distanceTo(prev[j]));
          if(footing&&j%3===2)slip=Math.max(slip,now[j].distanceTo(start[j]));
        }
        // Ankle controls are not shin children. A stationary control
        // alone does not guarantee that the trouser leg reaches the shoe.
        for(const j of [1,4]){
          const axis=joints[j].worldToLocal(now[j+1].clone()).normalize();
          assert.ok(axes[(j-1)/3].dot(axis)>.98,id+' shin direction '+f+' '+axes[(j-1)/3].dot(axis));
        }
        prev=now;
      }
      t.diagnostic([figure,id,seated?'sit':'rise',...peak.map(v=>v.toFixed(3)),slip.toFixed(3)].join(' '));
      assert.ok(Math.max(...peak)<=1.5,id+' '+peak);
      assert.ok(slip<1.6,id+' foot drift '+slip);
      assert.ok((prev[0].y-start[0].y)*(seated?-1:1)>12,id+' completes within the original duration');
    }
  }
});
