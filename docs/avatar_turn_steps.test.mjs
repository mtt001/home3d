import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

test('a quarter turn into a short walk keeps the drawn feet low', {skip:!process.env.HOME3D_THREE_MODULE}, async () => {
  const {avatar,feet,THREE:T}=await load();
  const v=()=>new T.Vector3();
  for(let i=0;i<150;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  const base=feet.map(f=>f.getWorldPosition(v()).y), lifts=[];
  for(let i=0;i<86;i++){
    const t=i/60, yaw=Math.min(Math.PI/2,t*2.38);
    const u=Math.max(0,Math.min(1,(t-.7)/.72)), x=56*u*u*(3-2*u);
    avatar.update({x,z:0,yaw,walking:t>=.7&&t<1.42,freeWalk:true,walkDistance:x,visible:true,dt:1/60});
    avatar.root.updateMatrixWorld(true);
    lifts.push(feet.map((f,j)=>f.getWorldPosition(v()).y-base[j]));
  }
  assert.ok(Math.max(...lifts.flat())<=5.5, 'ankle clearance '+Math.max(...lifts.flat()));
  for(let j=0;j<2;j++){
    let air=0;
    for(const row of lifts){
      air=row[j]>1.5?air+1:0;
      assert.ok(air<=18, 'foot airborne for '+air/60+' seconds');
    }
  }
});
