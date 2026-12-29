import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);

test('shirt and forearm fill out toward the shoulder and elbow without widening the wrist',{skip},async t=>{
  const {avatar,THREE:T}=await load();
  avatar.hide();
  for(let i=0;i<30;i++)avatar.update({visible:true,x:0,z:0,yaw:0,freeWalk:true,time:i/30,dt:1/30});
  avatar.root.updateMatrixWorld(true);
  const m=avatar.root.getObjectByName('outfit-baked');
  const vertices=name=>{
    const p=m.userData.parts.find(q=>q.name==='outfit-'+name);
    return Array.from({length:p.vertexCount},(_,i)=>m.getVertexPosition(p.vertexStart+i,new T.Vector3()).applyMatrix4(m.matrixWorld));
  };
  const width=a=>Math.max(...a.map(p=>p.x))-Math.min(...a.map(p=>p.x));
  const arm=vertices('continuous-sleeve-l'),both=arm.concat(vertices('continuous-sleeve-r'));
  const shoulders=width(both.filter(p=>p.y>=130&&p.y<=140)),forearm=width(arm.slice(378,396)),wrist=width(arm.slice(450,468));
  t.diagnostic(JSON.stringify({shoulders,forearm,wrist}));
  assert.ok(shoulders>47.5&&shoulders<51&&forearm>8.55&&forearm<9.6&&wrist<5.2);
});
