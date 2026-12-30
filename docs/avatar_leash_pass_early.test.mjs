import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createWorldLeashes } from './avatar_leashes.js';

const three = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
// The umbrella comes up before the leads have changed hands, so his hands never meet for it.
for (const fps of [10, 30, 60]) test('an early umbrella does not fling a lead across to the other hand, ' + fps + ' fps', {skip:!three}, async () => {
  const T = await import(pathToFileURL(three));
  const scene = new T.Scene(), ropes = createWorldLeashes({THREE:T,scene});
  const hands = [new T.Vector3(-4,96,-30),new T.Vector3(4,96,-30)];
  const tips = [new T.Vector3(-40,40,-80),new T.Vector3(40,40,-80)];
  const last = [new T.Vector3(),new T.Vector3()], p = new T.Vector3(), v = new T.Vector3();
  let opened = false, biggest = 0;
  for(let f=0;f<fps*4;f++){
    const m=scene.userData.leashExchange;
    if(m.passing && m.blend>.2 && m.blend<1)opened=true;
    m.free=opened?undefined:true;
    if(opened){ // his hands part over a fifth of a second, as the umbrella takes one
      hands[0].x=Math.max(-22,hands[0].x-90/fps); hands[1].x=Math.min(22,hands[1].x+90/fps);
    }
    const x=Math.min(40,-40+f*120/fps);
    tips[0].x=x;tips[1].x=-x;
    ropes.update({hands,tips,yaw:0,dt:1/fps});
    ropes.meshes.forEach((mesh,i)=>{
      p.set(0,0,0);
      for(let j=0;j<6;j++)p.add(v.fromBufferAttribute(mesh.geometry.attributes.position,j));
      p.divideScalar(6);
      if(f>fps)biggest=Math.max(biggest,p.distanceTo(last[i])*fps);
      last[i].copy(p);
    });
  }
  ropes.dispose();
  assert.ok(opened);
  assert.ok(biggest<=250, 'lead moved at '+biggest.toFixed(0)+' cm/s');
});
