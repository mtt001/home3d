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
      // passed from fist to fist: on the line between the palms, and that line is short by then
      const line=new T.Line3(p[0],p[1]),q=line.closestPointToPoint(c,true,new T.Vector3());
      const loose=Math.min(c.distanceTo(p[0]),c.distanceTo(p[1]));
      assert.ok(loose<2||c.distanceTo(q)<1&&line.distance()<10,'rope '+loose.toFixed(1)+' cm from a palm');
    }
  }
  assert.ok(transferred,'assignment changed');
  assert.ok(near>6&&near<10,'palms at transfer: '+near.toFixed(2)+' cm');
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

test('an exchange that is broken off lets the hands swing back, elbows by the ribs', {skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load(),scene=avatar.root.parent,ropes=createWorldLeashes({THREE:T,scene});
  const names=['palml','palmr'],p=names.map(()=>new T.Vector3()),last=names.map(()=>null),e=new T.Vector3(),tips=[new T.Vector3(-40,40,-80),new T.Vector3(40,40,-80)];
  let most=0,wide=0,stopped=-1;
  for(let f=0;f<320;f++){
    const m=scene.userData.leashExchange;
    if(stopped<0&&m.blend>.45&&m.blend<.55)stopped=f;
    avatar.update({x:0,z:0,yaw:0,visible:true,walking:true,walkDistance:4000+f*2,dt:1/60,holdLeash:[1,stopped<0?1:Math.min(1,Math.max(0,Math.abs(f-stopped-30)/30))]});
    avatar.root.updateMatrixWorld(true);
    names.forEach((n,i)=>{bone(n).localToWorld(p[i].set(0,.18,0));if(last[i]&&f>30)most=Math.max(most,p[i].distanceTo(last[i]));last[i]=p[i].clone();
      if(m.k>.95){bone(i?'lowerarmr':'lowerarml').getWorldPosition(e);wide=Math.max(wide,Math.abs(e.x));}});
    if(f>=20){const x=Math.min(40,-40+(f-20)*2);tips[0].x=x;tips[1].x=-x;}
    ropes.update({hands:p,tips,yaw:0,dt:1/60});
  }
  assert.ok(stopped>0,'the exchange was under way');
  assert.ok(most<8,'a hand moves '+most.toFixed(1)+' cm in one frame');
  assert.ok(wide<32,'elbow '+wide.toFixed(1)+' cm from the middle');
});

test('in rain the leads still change hands, and a lead on its way always arrives', {skip},async()=>{
  const {pathToFileURL}=await import('node:url');
  const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE));
  for(const kind of ['rain','broken off']){
    const scene=new T.Scene(),ropes=createWorldLeashes({THREE:T,scene}),m=scene.userData.leashExchange;
    const hands=[new T.Vector3(-4,96,-30),new T.Vector3(4,96,-30)],tips=[new T.Vector3(-40,40,-80),new T.Vector3(40,40,-80)],c=new T.Vector3(),v=new T.Vector3();
    m.free=kind==='rain'?undefined:true;let off=-1;
    for(let f=0;f<240;f++){
      const x=Math.min(40,-40+f*2);tips[0].x=x;tips[1].x=-x;
      if(kind!=='rain'&&off<0&&m.blend>.47&&m.blend<.55){off=f;m.free=false;}
      if(off>=0)hands.forEach((h,i)=>{h.x=(i?1:-1)*Math.min(26,4+(f-off)*2);});
      ropes.update({hands,tips,yaw:0,dt:1/60});
    }
    assert.equal(m.crossed,1,kind);assert.equal(m.blend,1,kind);
    ropes.meshes.forEach((mesh,i)=>{const a=mesh.geometry.attributes.position;c.set(0,0,0);for(let j=0;j<6;j++)c.add(v.fromBufferAttribute(a,j));
      assert.ok(c.divideScalar(6).distanceTo(hands[i^1])<2,kind+': lead '+i+' in the hand on its side');});
  }
});
