import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { readFileSync } from 'node:fs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test('reading spread stays at a comfortable eye distance with both hands on its edges', {skip}, async () => {
  const { avatar, THREE: T, bone } = await load();
  const v = () => new T.Vector3();
  // Use the actual chair height and facing when checking reading distance.
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture),a=station('read',model.furniture,nav,nav.spawn());
  for (let i = 0; i <= 540; i++) {
    avatar.update({x:a.seat.x,z:a.seat.y,yaw:a.yaw,visible:true,dt:1/60,seated:true,seatOffset:a.seat.seatOffset,
      life:{...a,id:'read',t:i/60,weight:Math.min(1,i/90),choreography:true}});
    if (i < 150 || i % 15) continue;
    const frame = avatar.root.getObjectByName('life-reader');
    const eye = bone('head').localToWorld(v().set(0,.175,.256));
    const center = frame.getWorldPosition(v());
    assert.ok(center.y < bone('upperarml').getWorldPosition(v()).y-20,
      'spread stays below the shoulders');
    const distance = eye.distanceTo(center);
    assert.ok(distance >= 38 && distance <= 48, 'eye to spread '+distance.toFixed(1));
    for (const side of ['l','r']) {
      if (side === 'r' && i/60%10 > 4.35 && i/60%10 < 7.7) continue;
      const tip = bone('fseg-'+side+'-0-c').getWorldPosition(v());
      const p = frame.worldToLocal(tip);
      assert.ok(Math.abs(p.z) < 5 && Math.abs(p.x) < 16, side+' index '+p.toArray().join(','));
    }
  }
});
