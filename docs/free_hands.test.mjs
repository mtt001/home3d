import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('free hands follow the seam and swing in the sagittal plane', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load(),p=n=>bone(n).getWorldPosition(new T.Vector3()),deg=180/Math.PI;
  for(const walking of [false,true]){
    avatar.hide();
    let back=Infinity,forward=-Infinity;
    for(let i=0;i<180;i++){
      avatar.update({x:0,z:walking?-i*1.8:0,yaw:0,walking,freeWalk:true,walkDistance:i*1.8,visible:true,dt:1/60});
      if(i<90)continue;
      const across=p('upperlegr').sub(p('upperlegl')).setY(0).normalize();
      const ahead=new T.Vector3(across.z,0,-across.x);
      for(const s of ['l','r']){
        const upper=p('lowerarm'+s).sub(p('upperarm'+s)).normalize();
        const fore=p('palm'+s).sub(p('lowerarm'+s)).normalize();
        const arm=p('palm'+s).sub(p('upperarm'+s)).normalize();
        const elbow=upper.angleTo(fore)*deg;
        const wrist=new T.Vector3(0,1,0).applyQuaternion(bone('palm'+s).getWorldQuaternion(new T.Quaternion())).angleTo(fore)*deg;
        const swing=Math.atan2(arm.dot(ahead),-arm.y)*deg;
        back=Math.min(back,swing);forward=Math.max(forward,swing);
        assert.ok(walking ? elbow>=23&&elbow<=37 : elbow>=10&&elbow<=20, 'elbow '+elbow);
        assert.ok(wrist<2, 'wrist '+wrist);
        if(!walking){
          assert.ok(Math.asin(Math.abs(upper.dot(across)))*deg<8.1);
          const seam=p('fseg-'+s+'-1-c').sub(p('upperleg'+s)).dot(ahead);
          assert.ok(Math.abs(seam)<=3,'seam '+seam);
        } else assert.ok(swing>=-17&&swing<=28,'swing '+swing);
      }
    }
    if(walking){assert.ok(back<-12);assert.ok(forward>22);}
  }
});
