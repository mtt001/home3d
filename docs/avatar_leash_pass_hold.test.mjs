import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createWorldLeashes } from './avatar_leashes.js';

const three = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
test('opening the umbrella during a pass preserves the path of the lead', {skip:!three}, async () => {
  const T = await import(pathToFileURL(three));
  const scene = new T.Scene(), ropes = createWorldLeashes({THREE:T,scene});
  const hands = [new T.Vector3(-4,96,-30),new T.Vector3(4,96,-30)];
  const tips = [new T.Vector3(-40,40,-80),new T.Vector3(40,40,-80)];
  const last = [new T.Vector3(),new T.Vector3()], p = new T.Vector3(), v = new T.Vector3();
  let opened = false, biggest = 0;
  for(let f=0;f<240;f++){
    const m=scene.userData.leashExchange;
    if(m.blend>.47 && m.blend<.52){opened=true;}
    m.free=opened?undefined:true;
    const x=Math.min(40,-40+f*2);
    tips[0].x=x;tips[1].x=-x;
    ropes.update({hands,tips,yaw:0,dt:1/60});
    ropes.meshes.forEach((mesh,i)=>{
      p.set(0,0,0);
      for(let j=0;j<6;j++)p.add(v.fromBufferAttribute(mesh.geometry.attributes.position,j));
      p.divideScalar(6);
      if(f>60)biggest=Math.max(biggest,p.distanceTo(last[i]));
      last[i].copy(p);
    });
  }
  ropes.dispose();
  assert.ok(opened);
  assert.ok(biggest<=6, 'lead moved '+biggest.toFixed(2)+' cm');
});
