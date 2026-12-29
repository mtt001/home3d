import test from 'node:test';
import assert from 'node:assert/strict';
import { createLeashSides, createWorldLeashes } from './avatar_leashes.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)&&'no Three.js';
test('the drawn palms meet before the leads change hands', {skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load(),scene=avatar.root.parent;
  const ropes=createWorldLeashes({THREE:T,scene});
  const palms=[bone('palml'),bone('palmr')],p=[new T.Vector3(),new T.Vector3()];
  const tips=[new T.Vector3(-40,40,-80),new T.Vector3(40,40,-80)];
  let near=Infinity,transferred=false,last=0;
  for(let frame=0;frame<220;frame++){
    const dt=1/60;
    avatar.update({x:0,z:0,yaw:0,visible:true,walking:true,walkDistance:frame*2,dt,holdLeash:[1,1]});
    avatar.root.updateMatrixWorld(true);
    palms.forEach((b,i)=>b.localToWorld(p[i].set(0,.18,0)));
    if(frame>=20){const x=Math.min(40,-40+(frame-20)*2);tips[0].x=x;tips[1].x=-x;}
    ropes.update({hands:p,tips,yaw:0,dt});
    const m=scene.userData.leashExchange;
    if(m.blend<1&&Math.abs(m.blend-.5)<.03)near=Math.min(near,p[0].distanceTo(p[1]));
    if(m.crossed!==last){transferred=true;last=m.crossed;}
    for(const mesh of ropes.meshes){
      const a=mesh.geometry.attributes.position,c=new T.Vector3(),v=new T.Vector3();
      for(let j=0;j<6;j++)c.add(v.fromBufferAttribute(a,j));
      c.divideScalar(6);
      assert.ok(Math.min(c.distanceTo(p[0]),c.distanceTo(p[1]))<2,'rope stays at a palm');
    }
  }
  assert.ok(transferred,'assignment changed');
  assert.ok(near<4,'palms at transfer: '+near.toFixed(2)+' cm');
});

test('a held prop postpones the exchange', {skip},async()=>{
  const {pathToFileURL}=await import('node:url');
  const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE));
  const sides=createLeashSides(T),hands=[new T.Vector3(-22,92,0),new T.Vector3(22,92,0)];
  const tips=[new T.Vector3(-40,40,-80),new T.Vector3(40,40,-80)];
  sides.step(hands,tips,0,1/60);
  sides.motion.free=false;
  tips[0].x=0;tips[1].x=0;
  for(let i=0;i<90;i++)sides.step(hands,tips,0,1/60);
  for(let i=0;i<90;i++){
    tips[0].x=Math.min(40,i);tips[1].x=-tips[0].x;
    sides.step(hands,tips,0,1/60);
  }
  assert.equal(sides.motion.crossed,0);
  sides.motion.free=true;
  for(let i=0;i<90;i++)sides.step(hands,tips,0,1/60);
  assert.equal(sides.motion.crossed,1);
  assert.equal(sides.motion.blend,1);
});
