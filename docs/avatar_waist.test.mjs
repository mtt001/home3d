// Exercise the baked, skinned garment. The left and right panels use
// mirrored angular indices around the front rise, back seam and saddle.
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {FITNESS,WARMUP,makePose,movePose} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('tailored trouser rise and mirrored center fly use visible vertex tints',{skip},async()=>{
  const {avatar}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const parts=['l','r'].map(s=>mesh.userData.parts.find(p=>p.name==='outfit-continuous-trouser-'+s));
  const color=mesh.geometry.attributes.color;
  const at=(side,i,j)=>{
    const p=parts[side],v=p.vertexStart+18*i+j;
    return [color.getX(v),color.getY(v),color.getZ(v)];
  };
  const luminance=c=>c[0]+c[1]+c[2];
  for(let side=0;side<2;side++){
    const center=side===0?6:3;
    assert.ok(luminance(at(side,4,center))<luminance(at(side,3,center)),'waistband row is darker than highlight');
    assert.ok(luminance(at(side,4,center))<luminance(at(side,5,center)),'waistband row is darker than lower highlight');
    assert.ok(luminance(at(side,6,center))<luminance(at(side,6,center===6?5:4)),'fly center is darker than adjacent fabric');
  }
});

test('both trouser panels meet during gait, seated transfer and leg flexion',{skip},async()=>{
  const {avatar,bone,THREE:T}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked'),pose=makePose();
  const torso=bone('torso'),mx=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3();
  const starts=['l','r'].map(s=>mesh.userData.parts.find(p=>p.name==='outfit-continuous-trouser-'+s).vertexStart);
  const read=(side,i,j,v)=>mesh.getVertexPosition(starts[side]+18*i+j,v).applyMatrix4(mx);
  const modes=['walk','jog','squat','lunge','kneeTouch','seated','pushup'];
  let frames=0;
  for(const id of modes){
    const move=[...FITNESS,...WARMUP].find(m=>m.id===id)??{id};
    avatar.hide();
    for(let f=-45;f<126;f++){
      const exercise={pose:movePose(pose,move,Math.max(0,f)/60)};
      const mode=id==='walk'?{walking:true,walkDistance:2*(f+45)}:id==='seated'?{seated:f>=0&&f<70,seatTop:42}:{exercise};
      avatar.update({x:0,z:id==='walk'?-2*(f+45):0,yaw:0,time:frames++/60,dt:1/60,visible:true,...mode});
      avatar.root.updateMatrixWorld(true);
      if(f<0 || f%3)continue;
      mx.copy(torso.matrixWorld).invert().multiply(mesh.matrixWorld);
      for(let i=0;i<=7;i++)for(let k=6;k<=12;k++){
        if(i<7&&k!==6&&k!==12)continue;
        read(0,i,k,a); read(1,i,(27-k)%18,b);
        assert.ok(a.distanceTo(b)<1e-5,id+' seam frame '+f);
      }
      // The waist sits inside the untucked shirt. Neither upper leg
      // should punch through it as the other leg takes the weight.
      for(let s=0;s<2;s++)for(let j=0;j<18;j++){
        read(s,0,j,a);
        const cutAway=s===0 ? j>6&&j<12 : j<3||j>15;
        if(!cutAway)assert.ok(a.y>-.81 && Math.hypot(a.x/.46,(a.z-.035)/.32)<1,id+' hem');
        if(id==='walk'||id==='jog')for(let i=5;i<13;i++){
          read(s,i,j,b);
          if(b.y>-.924)assert.ok(Math.hypot(b.x/.463,(b.z-.035)/.325)<1.025,id+' swinging hip');
        }
      }
    }
  }
});
