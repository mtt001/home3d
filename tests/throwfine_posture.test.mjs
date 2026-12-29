import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const available=!!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
test('the squeeze turns the shoulders and steps the shoes around',{skip:!available},async()=>{
  const {avatar,THREE:T,bone}=await load(),l=bone('upperarml'),r=bone('upperarmr');
  const feet=[bone('footl'),bone('footr')],v=new T.Vector3(),w=new T.Vector3(),target=new T.Vector3();
  avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/60});
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const soles=feet.map((foot,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+(i?'r':'l'));
    const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
    return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
      .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
  });
  for(const fps of [10,30,60]){
    const last=[null,null];let lifted=0;
    for(let i=0;i<3*fps;i++){
      const t=i/fps,yaw=Math.min(1,t)*Math.PI/2,a=yaw+.7;
      target.set(800+100*Math.sin(a),30,250-100*Math.cos(a));
      avatar.update({visible:true,x:800,z:250,yaw,dt:1/fps,
        play:{phase:'tease',age:t,weight:Math.min(1,t/.35),bend:0,target},dogs:[{x:target.x,y:target.z}]});
      avatar.root.updateMatrixWorld(true);
      r.getWorldPosition(v).sub(l.getWorldPosition(w));
      const chest=Math.atan2(v.z,-v.x),front=Math.atan2(Math.sin(yaw),-Math.cos(yaw));
      if(t>1.8){
        const turn=wrap(front-chest)*180/Math.PI;
        assert.ok(turn>=18&&turn<=32,'shoulder turn '+turn);
      }
      feet.forEach((foot,j)=>{
        const old=last[j];
        if(old){
          v.copy(soles[j][old.index]).applyMatrix4(foot.matrixWorld);
          if(v.y<=.5){
            assert.ok(Math.hypot(v.x-old.point.x,v.z-old.point.z)<=1.05,'planted slide');
          }
        }
        let low=Infinity,index=0;
        soles[j].forEach((p,k)=>{const y=w.copy(p).applyMatrix4(foot.matrixWorld).y;if(y<low){low=y;index=k;}});
        if(low>.5)lifted++;
        last[j]=low<=.5?{index,point:new T.Vector3().copy(soles[j][index]).applyMatrix4(foot.matrixWorld)}:null;
      });
    }
    assert.ok(lifted>0,'turn needs a step');
  }
});
