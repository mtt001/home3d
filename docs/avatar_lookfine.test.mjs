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
