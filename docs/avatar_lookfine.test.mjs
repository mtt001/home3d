import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {FITNESS,STRETCH,standPose,movePose} from './avatar_exercise.js';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);

test('the raised sleeve flares gradually from the rib seam instead of hanging off a narrow stem',{skip},async t=>{
  const {avatar,THREE:T,bone}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const pose=movePose(standPose(),STRETCH.find(m=>m.id==='reach'),6);
  for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose}});
  avatar.root.updateMatrixWorld(true);
  for(const side of ['l','r']){
    const start=mesh.userData.parts.find(p=>p.name.endsWith('continuous-sleeve-'+side)).vertexStart;
    const shoulder=bone('upperarm'+side).getWorldPosition(new T.Vector3());
    const out=shoulder.clone().sub(bone('torso').getWorldPosition(new T.Vector3())).setY(0).normalize();
    // Follow the strip sewn to the lowest middle point of the armhole.
    const bind=mesh.geometry.attributes.position;
    let j=0;
    for(let i=1;i<18;i++)if(bind.getY(start+i)<bind.getY(start+j)||
      bind.getY(start+i)===bind.getY(start+j)&&Math.abs(bind.getZ(start+i))<Math.abs(bind.getZ(start+j)))j=i;
    const lateral=k=>mesh.getVertexPosition(start+k*18+j,new T.Vector3()).applyMatrix4(mesh.matrixWorld).sub(shoulder).dot(out);
    const span=lateral(10)-lateral(0),mid=lateral(5)-lateral(0);
    t.diagnostic(side+' rib to sleeve '+span.toFixed(2)+' cm, halfway '+mid.toFixed(2));
    assert.ok(span>3&&mid>.44*span&&mid<.9*span,'abrupt ledge below the sleeve');
  }
});

test('the front hem rides above both thighs while sitting and at squat depth',{skip},async t=>{
  const {avatar,THREE:T}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
  const part=n=>mesh.userData.parts.find(a=>a.name.endsWith(n));
  const pelvis=avatar.root.getObjectByName('spine-base');
  const point=i=>pelvis.worldToLocal(mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld));
  const pose=movePose(standPose(),FITNESS.find(m=>m.id==='squat'),1.35);
  let min=Infinity;
  for(const seated of [false,true]){
    for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,seated,exercise:seated?null:{pose}});
    avatar.root.updateMatrixWorld(true);
    for(const side of ['l','r']){
      const leg=part('trouser-'+side),shirt=part('smooth-shirt-torso'),index=mesh.geometry.index;
      const triangles=[];
      for(let k=leg.indexStart;k<leg.indexStart+leg.indexCount;k+=3)
        triangles.push([0,1,2].map(i=>point(index.getX(k+i))));
      const gap=[];
      for(let j=1;j<=5;j++){
        const edge=point(shirt.vertexStart+21*(side==='l'?j:24-j)+2);
        const ray=new T.Ray(edge.clone().setY(0),new T.Vector3(0,-1,0));
        const y=Math.max(...triangles.map(a=>ray.intersectTriangle(...a,false,new T.Vector3())?.y??-Infinity));
        gap.push(Math.round((edge.y-y)*350)/10);
      }
      t.diagnostic((seated?'sit ':'squat ')+side+' cm '+gap);
      min=Math.min(min,...gap);
    }
  }
  assert.ok(Number.isFinite(min)&&min>=0,'thigh cuts through shirt by '+(-min)+' cm');
});

test('a narrow turned hem follows the back of the hips with shallow cloth ripples',{skip},async t=>{
  const {avatar}=await load(),m=avatar.root.getObjectByName('outfit-baked');
  const shirt=m.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso'),pos=m.geometry.attributes.position;
  const at=(i,j)=>shirt.vertexStart+21*i+j;
  const tail=pos.getZ(at(12,2)),width=pos.getX(at(6,2));
  const relief=[10,11,12,13,14].map(i=>pos.getZ(at(i,5))-pos.getZ(at(i,2)));
  t.diagnostic(JSON.stringify({tail,width,relief}));
  assert.ok(tail>-.297&&width<.486,'hem flares out over the hips');
  assert.ok(Math.max(...relief)-Math.min(...relief)>.009,'flat panel across the back');
});

test('apron side edges fall below the lap, with only a small swing on a stride',{skip},async t=>{
  const {avatar,THREE:T}=await load(),a=avatar.root.getObjectByName('outfit-apron');
  const base=avatar.root.getObjectByName('spine-base');
  const at=(r,j)=>base.worldToLocal(a.getVertexPosition(r*13+j,new T.Vector3()).applyMatrix4(a.matrixWorld));
  let swing=0,drop=Infinity;
  for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30});
  for(const mode of ['walk','sit','squat']){
    const pose=movePose(standPose(),FITNESS.find(m=>m.id==='squat'),1.35);
    for(let i=0;i<90;i++){
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,seated:mode==='sit',exercise:mode==='squat'?{pose}:null,walking:mode==='walk',walkDistance:i*3});
      avatar.root.updateMatrixWorld(true);
      if(mode==='walk')swing=Math.max(swing,at(18,6).z-at(13,6).z);
    }
    if(mode!=='walk')drop=Math.min(drop,at(17,6).y-Math.max(at(17,0).y,at(17,12).y));
  }
  t.diagnostic(JSON.stringify({swing,drop}));
  assert.ok(swing<.23&&drop>.09,'stiff apron panel');
});

test('standing settles onto one leg with knees above the shoes',{skip},async t=>{
  const {avatar,bone,THREE:T}=await load();
  const at=n=>bone(n).getWorldPosition(new T.Vector3()).x;
  avatar.hide();
  let offset=0,stance=0,shift=0;
  for(let i=0;i<=270;i++){
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,freeWalk:true,time:i/30});
    avatar.root.updateMatrixWorld(true);
    if(i<120)continue;
    const l=at('footl'),r=at('footr');
    stance=Math.max(stance,Math.abs(l-r));
    shift=Math.max(shift,Math.abs(at('hips')-(l+r)/2));
    offset=Math.max(offset,Math.abs(at('lowerlegl')-l),Math.abs(at('lowerlegr')-r));
  }
  t.diagnostic(JSON.stringify({offset,stance,shift}));
  assert.ok(stance<26 && offset<3.5 && shift>4.9 && shift<7);
});

test('front view of free standing: narrow inseam, soft knee and a lifted support hip',{skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),m=avatar.root.getObjectByName('outfit-baked');
  avatar.hide();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  for(let i=0;i<270;i++)avatar.update({visible:true,x:0,z:0,yaw:0,freeWalk:true,time:i/30,dt:1/30});
  avatar.root.updateMatrixWorld(true);
  const gap=r=>['l','r'].reduce((sum,s)=>{
    const start=m.userData.parts.find(p=>p.name.endsWith('continuous-trouser-'+s)).vertexStart;
    return sum+Math.min(...Array.from({length:18},(_,j)=>(s==='l'?-1:1)*m.getVertexPosition(start+r*18+j,new T.Vector3()).applyMatrix4(m.matrixWorld).x));
  },0);
  const thighs=[8,9,10,11].map(gap),knee=gap(14),span=at('footr').x-at('footl').x;
  const lift=Math.abs(at('upperlegl').y-at('upperlegr').y);
  const toes=['footl','footr'].map(n=>{const e=bone(n).matrixWorld.elements;return Math.abs(Math.atan2(e[4],-e[6])*180/Math.PI)});
  t.diagnostic(JSON.stringify({thighs,knee,span,lift,toes}));
  assert.ok(thighs.every(x=>x>=0&&x<=3)&&knee>=4&&knee<=8);
  assert.ok(span>=14&&span<=18&&lift>=1.5&&lift<=2.5&&toes.every(x=>x>=6&&x<=10));
});
