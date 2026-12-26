import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
test('phone thumb and fingertips meet opposite long edges', { skip }, async () => {
  const { avatar, THREE: T } = await load();
  for (let i = 0; i < 360; i++) avatar.update({ x: 0, z: 0, yaw: 0, visible: true, dt: 1 / 60,
    life: { id: 'phone', t: 3 + i / 60, weight: 1 } });
  const phone = avatar.root.getObjectByName('daily-phone').children[0];
  const skin = avatar.root.getObjectByName('outfit-baked');
  const v = new T.Vector3();
  phone.updateWorldMatrix(true, false);
  const gaps=[];
  for (const [name, edge] of [['thumb-r', -3.6], ...[0,1,2,3].map(i => ['finger-r-'+i+'-c', 3.6])]) {
    const part = skin.userData.parts.find(p => p.name === 'outfit-' + name);
    let distance = Infinity, closest;
    for (let j = 0; j < part.vertexCount; j++) {
      phone.worldToLocal(skin.localToWorld(skin.getVertexPosition(part.vertexStart+j, v)));
      const d = Math.hypot(v.x-edge, Math.max(0,Math.abs(v.y)-7.3), Math.max(0,Math.abs(v.z)-.45));
      if(d<distance){distance=d;closest=v.toArray()}
    }
    gaps.push([name,distance,closest]);
  }
  console.log(JSON.stringify({gaps}));
  for(const [name,distance] of gaps) assert.ok(distance < 1.3, name + ' edge gap ' + distance.toFixed(2) + ' cm');
});

test('idle to full-weight phone changes fingers gradually', { skip }, async () => {
  const { avatar, bone } = await load();
  const digits = ['l','r'].flatMap(s => [0,1,2,3].flatMap(f =>
    ['a','b','c'].map(j => bone('fseg-'+s+'-'+f+'-'+j))));
  const opts = {x:0,z:0,yaw:0,visible:true,dt:1/60};
  for(let i=0;i<90;i++) avatar.update(opts);
  const prev=digits.map(b=>b.quaternion.clone());
  for(let i=0;i<120;i++){
    avatar.update({...opts,life:{id:'phone',t:4+i/60,weight:1}});
    for(let j=0;j<digits.length;j++){
      assert.ok(prev[j].angleTo(digits[j].quaternion)<.06,'finger jump '+j);
      prev[j].copy(digits[j].quaternion);
    }
  }
});
