import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
let three=false;
try { if(process.env.THREE_MODULE) {await import(process.env.THREE_MODULE);three=true;} } catch {}
const raw=readFileSync(new URL('../docs/model.json',import.meta.url),'utf8');
test('dogs leave room as the owner walks and waits stay brief',{skip:!three},t=>{
  let overlap=0,near=0,minGap=Infinity,minCase="",seconds=0,longest=0,shaking=0;
  for(let seed=0;seed<40;seed++)for(const hour of [8,14,19]){
    const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed});
    const owner={x:680,y:320,yaw:Math.PI/2};
    const route=[];
    const room={hour,life:true,dogLife:true,dogPair:false,owner};
    b.setLivingRoom(room);
    const waits=[0,0];
    for(let tick=0;tick<1200;tick++){
      const phase=tick%240,dir=phase>=100&&phase<170?1:phase>=170&&phase<230?-1:0;
      owner.yaw=dir<0?-Math.PI/2:Math.PI/2;
      route.length=0;
      if(dir){
        const end=dir>0?890:680;
        for(let x=owner.x+dir*4;dir>0?x<=end:x>=end;x+=dir*4)route.push({x,y:320});
        room.ownerPath=route;
      }else room.ownerPath=null;
      const ps=b.update(.1);
      if(dir)owner.x=Math.max(680,Math.min(890,owner.x+dir*3.5*b.ownerStride));
      for(let i=0;i<2;i++){
        const p=ps[i];seconds+=.1;
        if(p.sofa||!['walk','stand','idle'].includes(p.state))continue;
        let gap=Infinity;
        const c=Math.cos(p.heading),s=Math.sin(p.heading),fx=Math.sin(owner.yaw),fy=-Math.cos(owner.yaw);
        for(let u=-19;u<=19;u+=3.8)for(let v=-10;v<=16;v+=2)
          gap=Math.min(gap,Math.hypot(p.x+u*c-owner.x-v*fx,p.y+u*s-owner.y-v*fy));
        if(gap<minGap){minGap=gap;minCase=`seed ${seed} hour ${hour} tick ${tick} dog ${i} state ${p.state} activity ${p.activity||"-"} moving ${!!dir}`;}
        if(gap<35)near+=.1;
        if(gap<23)overlap+=.1;
        if(p.activity==='shake'&&room.ownerPath&&gap<35)shaking+=.1;
        if(room.ownerPath&&gap<35&&p.speed<1){waits[i]+=.1;longest=Math.max(longest,waits[i]);}
        else waits[i]=0;
      }
    }
  }
  t.diagnostic(`overlap ${(overlap/seconds*3600).toFixed(2)} s/h, under 35 cm ${(near/seconds*3600).toFixed(2)} s/h, minimum ${minGap.toFixed(1)} cm (${minCase}), max close wait ${longest.toFixed(1)} s, close crossing shakes ${shaking.toFixed(1)} s`);
  assert.ok(overlap/seconds*3600<8);
  assert.ok(longest<=4);
});
