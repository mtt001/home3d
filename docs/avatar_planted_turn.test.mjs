import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('a standing quarter turn leads with the head and limits drawn hip speed', {skip}, async()=>{
  const {avatar,bone,THREE:T}=await load(),v=()=>new T.Vector3();
  const p=n=>bone(n).getWorldPosition(v());
  const q=()=>bone('head').getWorldQuaternion(new T.Quaternion());
  const forward=()=>{const a=p('upperlegr').sub(p('upperlegl')).setY(0).normalize();return new T.Vector3(a.z,0,-a.x)};
  const yaw=d=>Math.atan2(d.x,d.z);
  const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))*180/Math.PI;
  for(const turn of [Math.PI/2,-Math.PI/2]){
    avatar.hide();
    let local,prev,peak=0;const rows=[];
    for(let i=0;i<150;i++){
      avatar.update({freeWalk:true,x:0,z:0,yaw:i<60?0:turn,visible:true,dt:1/60});
      avatar.root.updateMatrixWorld(true);
      const f=forward();
      if(i===59)local=f.clone().applyQuaternion(q().invert());
      if(!local)continue;
      const hip=yaw(f),head=yaw(local.clone().applyQuaternion(q()));
      if(i>60&&prev!==undefined){
        const speed=Math.abs(diff(hip,prev))*60;
        peak=Math.max(peak,speed);
        if(speed>40)rows.push({hip,head,sign:Math.sign(diff(hip,prev))});
      }
      prev=hip;
    }
    const end=prev,leads=rows.filter(r=>Math.abs(diff(end,r.hip))>15).map(r=>r.sign*diff(r.head,r.hip));
    assert.ok(peak<=150,`hip peak ${peak.toFixed(1)} deg/s`);
    assert.ok(leads.length>=15,`only ${leads.length} turning frames`);
    const mean=leads.reduce((a,b)=>a+b,0)/leads.length;
    assert.ok(mean>=5&&mean<=35,`head lead ${mean.toFixed(1)} degrees`);
  }
});
