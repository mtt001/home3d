import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {withFigure} from '../tools/figure_fixture.mjs';

test('a failed portrait leaves the fallback eyelids and gaze on the live buffers',{
  skip:!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE)
},async t=>{
  const win=globalThis.window;
  delete globalThis.window;
  const {THREE:T}=await load();
  if(win!==undefined)globalThis.window=win;
  const {createAvatar}=await import('./avatar_rig.js');
  const original=globalThis.fetch;
  let missed=false;
  t.mock.method(globalThis,'fetch',async req=>{
    const url=new URL(typeof req==='string'?req:req.url);
    if(url.protocol==='blob:')return original(req);
    if(url.pathname.includes('owner-v7-b1.')){
      missed=true;return new Response(null,{status:404});
    }
    return new Response(readFileSync(url));
  });
  const a=createAvatar({THREE:T,scene:new T.Scene(),onError:e=>{throw e}});
  await withFigure('real',()=>a.load());
  assert.ok(missed&&a.root.getObjectByName('owner-hands'));
  assert.ok(!a.root.getObjectByName('owner-v7-r5'));
  const m=a.root.getObjectByName('outfit-baked'),cam=new T.PerspectiveCamera();
  const eyes=m.userData.parts.filter(p=>/-(eyelid|almond-eye)$/.test(p.name));
  assert.equal(eyes.length,4);
  const initial=new Map(),motion=new Set();
  for(let i=0;i<300;i++){
    a.update({visible:true,x:0,z:0,yaw:0,dt:1/60,lookAt:i<150?{x:90,y:140,z:-140}:{x:-90,y:140,z:-140}});
    cam.position.copy(a.root.getObjectByName('head-fit').localToWorld(new T.Vector3(0,0,2)));
    cam.updateMatrixWorld();m.onBeforeRender(null,null,cam);
    for(const part of eyes){
      const start=part.vertexStart*3;
      const p=m.geometry.attributes.position.array.subarray(start,start+part.vertexCount*3);
      if(!i)initial.set(part,p.slice());
      else if(p.some((v,k)=>Math.abs(v-initial.get(part)[k])>.0001))motion.add(part);
    }
  }
  assert.equal(motion.size,4);
  assert.ok(!a.root.getObjectByName('real-trousers'));
});
