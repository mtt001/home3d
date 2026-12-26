import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';
import { applyKitchenPhoto } from './kitchen_photo.js';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('fridge finger curl stays within 400 degrees per second', { skip }, async () => {
  const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav = createNav(model, () => model.furniture);
  const place = station('fridge', model.furniture, nav, nav.spawn());
  const { avatar, bone } = await load();
  const chains = ['l','r'].flatMap(s => [0,1,2,3].map(f =>
    ['a','b','c'].map(k => bone('fseg-'+s+'-'+f+'-'+k))));
  const last = chains.map(chain => chain.map(b => b.quaternion.clone()));
  let worst=0, at;
  for (let i=0;i<=840;i++) {
    avatar.update({ x:place.end.x,z:place.end.y,yaw:place.yaw,visible:true,dt:1/60,
      life:{...place,id:'fridge',t:i/60,weight:1,choreography:true} });
    for (let f=0;f<chains.length;f++) {
      let speed=0;
      for (let j=0;j<3;j++) {
        const q=chains[f][j].quaternion;
        if(i) speed+=q.angleTo(last[f][j])*180/Math.PI*60;
        last[f][j].copy(q);
      }
      if(speed>worst){worst=speed;at=[i,f]}
    }
  }
  console.log({worst,at});
  assert.ok(worst<=400.01, 'frame '+at?.[0]+' finger '+at?.[1]+' speed '+worst.toFixed(2));
});
