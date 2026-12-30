// What the end of a ball game leaves behind: his height, his shoes, his hips, and the ball.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make} from './throwfine_game_fixture.mjs';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE),DEG=Math.PI/180;

async function stage(fps){
  const A=await make(process.cwd()),{S,game,B,T}=A,dt=1/fps;
  // Both feet: the longest step a shoe makes while it is on the floor, and the hips.
  const watch=seconds=>{
    let flat=0,hips=0,chest=0;const was={};
    for(let i=0;i<Math.round(seconds*fps);i++){
      const r=A.frame(dt);
      for(const n of ['footl','footr']){
        const p=B[n].getWorldPosition(new T.Vector3());
        if(was[n]&&p.y<5.1&&was[n].y<5.1)flat=Math.max(flat,Math.hypot(p.x-was[n].x,p.z-was[n].z));
        was[n]=p;
      }
      if(r?.d&&i){hips=Math.max(hips,r.d.hips);chest=Math.max(chest,r.d.chest);}
    }
    return {flat:flat*fps,hips:hips*fps,chest:chest*fps};
  };
  const to=(phase,age)=>{A.set(phase);while(game.age<age-1e-6)A.frame(dt);};
  const fresh=()=>{A.cancel();A.view.clear();S.walk=false;S.extra={};S.x=800;S.z=250;S.yaw=0;S.land={x:800,z:100};watch(2);};
  return {A,watch,to,fresh};
}

test('ball games do not raise his body',{skip},async()=>{
  const {A,watch,to,fresh}=await stage(60),bone=A.avatar.root.getObjectByName('Bone')??A.bone('hips').parent;
  const height=()=>A.avatar.root.worldToLocal(bone.getWorldPosition(new A.T.Vector3())).y;
  fresh();const first=height();
  for(let n=0;n<3;n++){to('tease',1.2);to('ready',1.3);to('throw',1);A.set('');watch(1.5);}
  assert.ok(Math.abs(height()-first)<.5,`raised by ${(height()-first).toFixed(1)} cm`);
});

for(const fps of [60,10])test(`a game broken off slides no shoe and drops no hip at ${fps} fps`,{skip},async()=>{
  const {A,watch,to,fresh}=await stage(fps);
  for(const [phase,age] of [['ready',.8],['ready',1.2],['throw',.2]]){
    fresh();to('tease',1.2);
    if(phase==='throw')to('ready',1.3);
    to(phase,age);A.cancel();
    const m=watch(1.4),at=`${phase} ${age}: `;
    assert.ok(m.flat<60,`${at}a shoe slides at ${m.flat.toFixed(0)} cm/s`);
    assert.ok(m.hips<130,`${at}the hips move at ${m.hips.toFixed(0)} cm/s`);
    assert.ok(m.chest<130,`${at}the chest turns at ${m.chest.toFixed(0)} degrees/s`);
  }
});

test('after a throw to the side the shoes step home',{skip},async()=>{
  const {A,watch,to,fresh}=await stage(60);
  for(const side of [20,40,60,-60]){
    fresh();const yaw=side*DEG;
    A.S.land={x:800+Math.sin(yaw)*160,z:250-Math.cos(yaw)*160};
    to('tease',1.5);A.set('ready');
    while(A.game.age<1.3){A.S.yaw+=(yaw-A.S.yaw)*(1-Math.exp(-10/60));A.frame(1/60);}
    A.set('throw');while(A.game.age<.45)A.frame(1/60);
    const m=watch(1.4);
    assert.ok(m.flat<60,`${side} degrees: a shoe slides at ${m.flat.toFixed(0)} cm/s`);
  }
});

test('a ball broken off in the air stays on this side of where it was thrown',{skip},async()=>{
  const {A,watch,to,fresh}=await stage(60);
  for(const age of [.15,.3,.5]){
    fresh();to('tease',1.2);to('ready',1.3);to('throw',age);A.cancel();watch(3);
    assert.ok(A.ball.position.z>95&&A.ball.position.z<250,`stopped at ${age}: rests at ${A.ball.position.z.toFixed(0)}, thrown to 100`);
  }
});

test('walking off from a stopped game does not raise his body either',{skip},async()=>{
  const {A,watch,to,fresh}=await stage(60),bone=A.avatar.root.getObjectByName('Bone')??A.bone('hips').parent;
  const height=()=>A.avatar.root.worldToLocal(bone.getWorldPosition(new A.T.Vector3())).y;
  fresh();const first=height();
  for(let n=0;n<3;n++){
    to('tease',1.2);to('ready',1.3);to('throw',.1);A.cancel();
    A.S.walk=true;watch(1.2);fresh();
  }
  assert.ok(Math.abs(height()-first)<.5,`raised by ${(height()-first).toFixed(1)} cm`);
});

test('another command in mid-throw drops no hip',{skip},async()=>{
  const {A,watch,to,fresh}=await stage(60);
  for(const [phase,age] of [['ready',1.29],['throw',.1]]){
    fresh();to('tease',1.2);if(phase==='throw')to('ready',1.3);
    to(phase,age);A.cancel();A.set('come');A.view.clear();
    // The first frame counts here.
    let most=0;for(let i=0;i<60;i++)most=Math.max(most,A.frame(1/60).d.hips);
    assert.ok(most<2.5,`${phase} ${age}: the hips move ${most.toFixed(1)} cm in a frame`);
  }
});

test('a lead step once begun is finished',{skip},async()=>{
  const {A,to,fresh}=await stage(60);
  for(const age of [.65,.7,.75]){
    fresh();to('tease',1.2);to('ready',age);A.cancel();
    let most=0;for(let i=0;i<60;i++)most=Math.max(most,A.frame(1/60).d.footl);
    assert.ok(most<4,`stopped at ${age}: the shoe moves ${most.toFixed(1)} cm in a frame`);
  }
});

test('a standing activity right after a stopped throw keeps his height',{skip},async()=>{
  const {A,watch,to,fresh}=await stage(60),bone=A.avatar.root.getObjectByName('Bone')??A.bone('hips').parent;
  const height=()=>A.avatar.root.worldToLocal(bone.getWorldPosition(new A.T.Vector3())).y;
  fresh();const first=height();
  for(let n=0;n<3;n++){
    to('tease',1.2);to('ready',1.3);to('throw',.1);A.cancel();
    A.S.extra={life:{id:'wash',weight:1,t:2}};watch(1);fresh();
  }
  assert.ok(Math.abs(height()-first)<.5,`moved by ${(height()-first).toFixed(1)} cm`);
});
