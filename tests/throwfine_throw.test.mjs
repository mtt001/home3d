import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const available=!!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
const ramp=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
test('the throw steps, releases quickly and balances the free arm',{skip:!available},async()=>{
  const {avatar,THREE:T,bone}=await load(),right=bone('palmr'),left=bone('palml');
  const hips=bone('hips'),feet=[bone('footl'),bone('footr')];
  const p=new T.Vector3(),q=new T.Vector3(),target=new T.Vector3();
  avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/60});
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const shins=[bone('lowerlegl'),bone('lowerlegr')];
  const lengths=shins.map((b,i)=>b.getWorldPosition(p).distanceTo(feet[i].getWorldPosition(q)));
  const soles=feet.map((foot,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+(i?'r':'l'));
    const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
    return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
      .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
      .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
  });
  for(const fps of [10,30,60]){
    avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/fps});
    const contacts=[null,null];
    let previous=null,releasePeak=0,otherPeak=0,windLeft=null,releaseLeft=null,startHip=null,releaseHip=null;
    for(let i=0;i<Math.ceil(2*fps);i++){
      const t=i/fps,phase=t<1.3?'ready':'throw',age=phase==='ready'?t:t-1.3;
      target.set(850,30,100);
      const weight=phase==='ready'?1:ramp(1-age/.55);
      avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/fps,
        play:{phase,age,weight,bend:0,target},dogs:[]});
      avatar.root.updateMatrixWorld(true);
      feet.forEach((foot,j)=>{
        assert.ok(Math.abs(shins[j].getWorldPosition(p).distanceTo(foot.getWorldPosition(q))-lengths[j])<.3,'leg length');
        const old=contacts[j];
        if(old){
          p.copy(soles[j][old.index]).applyMatrix4(foot.matrixWorld);
          if(p.y<=.5)assert.ok(Math.hypot(p.x-old.point.x,p.z-old.point.z)<=1.05,'planted slide');
        }
        let low=Infinity,index=0;
        soles[j].forEach((v,k)=>{const y=p.copy(v).applyMatrix4(foot.matrixWorld).y;if(y<low){low=y;index=k;}});
        contacts[j]=low<=.5?{index,point:new T.Vector3().copy(soles[j][index]).applyMatrix4(foot.matrixWorld)}:null;
      });
      right.getWorldPosition(p);avatar.root.worldToLocal(p);
      const release=phase==='ready'?age>=1.20:age<=.12;
      if(previous){
        const speed=p.distanceTo(previous)*fps;
        if(release)releasePeak=Math.max(releasePeak,speed);
        else otherPeak=Math.max(otherPeak,speed);
        assert.ok(speed<=(release?700:250)+2,'hand speed '+[speed,fps,phase,age].join(' '));
      }
      previous=p.clone();
      left.getWorldPosition(q);avatar.root.worldToLocal(q);
      if(phase==='ready'&&age>.4||phase==='throw'&&age<.2)assert.ok(q.x<-15,'the free hand is beside him, not inside him: '+q.x.toFixed(1));
      if(phase==='ready'&&age>=.8&&windLeft===null)windLeft=q.z;
      if(phase==='throw'&&age<1/fps)releaseLeft=q.z;
      if(hips){
        hips.getWorldPosition(q);avatar.root.worldToLocal(q);
        if(t<1/fps)startHip=q.z;
        if(phase==='throw'&&age<1/fps)releaseHip=q.z;
      }
    }
    // About the speed the ball flies at: a faster hand ran on past the ball it had let go.
    assert.ok(releasePeak>180&&releasePeak<300,'hand at release '+releasePeak.toFixed(0)+' cm/s');
    assert.ok(releaseLeft>windLeft+10,'free arm balances');
    if(hips)assert.ok(releaseHip<startHip-1,'weight moves to front foot');
  }
});
