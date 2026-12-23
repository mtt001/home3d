// Outdoor steps: each foot is carried to its tread and the leg is solved to it, never stretched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!process.env.HOME3D_THREE_MODULE&&!process.env.THREE_MODULE&&'needs Three';

test('walking down 17 cm steps keeps thigh and shin length and plants the shoes on the treads',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const legs=['l','r'].map(s=>['thigh','shin','foot'].map(n=>bone(n+s)??bone({thigh:'upperleg',shin:'lowerleg',foot:'foot'}[n]+s)));
  const at=legs[0].map(()=>new T.Vector3()),rest=[],errors=[],last=[null,null];
  // The body's floor is the smooth slope; the treads step down under it.
  const tread=z=>-17*Math.floor(-z/34),floor=z=>.5*z+8.5;
  let distance=0,z=0;
  const stair=Object.assign((x,wz)=>tread(wz)-floor(z),{y:0,solve:true,most:8});
  for(let i=0;i<400;i++){
    distance+=Math.min(80,i*2)/60;z=-distance;
    avatar.update({x:0,z,yaw:0,walking:true,walkDistance:distance,visible:true,dt:1/60,holdLeash:true,stairAt:stair});
    avatar.root.updateMatrixWorld(true);
    legs.forEach((leg,k)=>{
      leg.forEach((b,m)=>b.getWorldPosition(at[m]));
      const length=[at[0].distanceTo(at[1]),at[1].distanceTo(at[2])];
      rest[k]??=length;
      length.forEach((v,m)=>assert.ok(Math.abs(v-rest[k][m])<rest[k][m]*.01,'leg '+k+' piece '+m+' '+v+' / '+rest[k][m]));
      // (the avatar is posed at floor 0; the caller lifts it to the body's floor)
      const now=at[2].clone();now.y+=floor(z);
      if(i>120&&last[k]&&now.distanceTo(last[k])*60<20&&Math.abs((now.z%34+34)%34-17)<12)errors.push(Math.abs(now.y-4.72-tread(now.z)));
      last[k]=now;
    });
  }
  assert.ok(errors.length>20,'planted samples '+errors.length);
  const near=errors.filter(e=>e<=4).length/errors.length;
  assert.ok(near>=.85,'within 4 cm: '+near);
});
