import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { browsing } from './life_pad.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
const update = (avatar,id,t,lap=0) => avatar.update({
  x:0,z:0,yaw:0,visible:true,dt:1/30,seated:true,seatOffset:42,
  life:{id,t,weight:Math.min(1,t/1.5),readerLap:lap,choreography:true}
});

test('a visible full book is already in both hands at pickup', {skip}, async () => {
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  let visible=0;
  for(let i=0;i<=90;i++){
    update(avatar,'read',i/30);
    const frame=avatar.root.getObjectByName('life-reader');
    if(!frame?.visible || frame.scale.x<.99 || !frame.parent.visible)continue;
    visible++;
    for(const side of ['l','r']){
      const p=frame.worldToLocal(bone('palm'+side).getWorldPosition(v()));
      assert.ok(Math.abs(Math.abs(p.x)-18)<3 && Math.abs(p.y+8)<3 && Math.abs(p.z+3)<3,
        side+' visible book wrist '+p.toArray());
    }
  }
  assert.ok(visible>5);
});

test('supporting palms face the back cover and fingers stay close behind it', {skip}, async () => {
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  for(let i=0;i<=360;i++){
    update(avatar,'read',i/30,1);
    if(i<90 || i%15 || (i/30)%10>4 && (i/30)%10<8)continue;
    const frame=avatar.root.getObjectByName('life-reader');
    for(const side of ['l','r']){
      const palm=avatar.root.getObjectByName('Palm'+side.toUpperCase());
      const q=frame.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(palm.getWorldQuaternion(new T.Quaternion()));
      assert.ok(v().set(0,0,-1).applyQuaternion(q).z>.9,side+' palm faces cover');
      for(let f=0;f<4;f++){
        const p=frame.worldToLocal(bone('fseg-'+side+'-'+f+'-c').getWorldPosition(v()));
        assert.ok(p.z>=-2 && p.z<=-.35,side+f+' behind cover '+p.toArray());
      }
    }
  }
});

test('tablet hand travels around the edge without crossing the plate at 30 Hz', {skip}, async () => {
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  const names=['palmr','lowerarmr',...Array.from({length:4},(_,f)=>['a','b','c'].map(s=>'fseg-r-'+f+'-'+s)).flat()];
  const last=new Map();
  let thumb, maxTip=0, maxAt;
  avatar.root.getObjectByName('PalmR').traverse(n=>{if(n.userData.handTip)thumb=n;});
  for(let i=0;i<=1200;i++){
    update(avatar,'pad',i/30);
    const frame=avatar.root.getObjectByName('life-pad');
    if(!frame)continue;
    if(!frame.visible || frame.parent.scale.x<.99 || !frame.parent.visible || !frame.parent.parent.visible){last.clear();continue;}
    const touch=browsing(i/30).touch;
    if(i>=60 && (touch===0 || touch===1)){
      const palm=avatar.root.getObjectByName('PalmR');
      const q=frame.getWorldQuaternion(new T.Quaternion()).invert()
        .multiply(palm.getWorldQuaternion(new T.Quaternion()));
      const face=v().set(0,0,-1).applyQuaternion(q);
      assert.ok(face.z<-.9, 'tablet palm faces the glass at '+i);
    }
    for(const name of [...names,'thumb-tip']){
      const world=name==='thumb-tip' ? thumb.localToWorld(v().fromArray(thumb.userData.handTip))
        : bone(name).getWorldPosition(v());
      const p=frame.worldToLocal(world), old=last.get(name);
      const outside=Math.hypot(Math.max(0,Math.abs(p.x)-14),Math.max(0,Math.abs(p.y)-10.75));
      if(name==='palmr')assert.ok(outside<=8,'palm outside plate '+outside+' at '+i);
      if(/^fseg-r-\d-c$/.test(name)&&outside>maxTip){maxTip=outside;maxAt=[name,i,p.toArray()];}
      if(old && (p.z-.4)*(old.z-.4)<0){
        const hit=old.clone().lerp(p,(.4-old.z)/(p.z-old.z));
        assert.ok(Math.abs(hit.x)>=14 || Math.abs(hit.y)>=10.75,
          name+' crosses glass '+hit.toArray()+' at '+i);

      }
      last.set(name,p.clone());
    }
  }
  console.log({maxTip,maxAt});
  assert.ok(maxTip<=4, 'fingertip outside plate ' + maxTip);
});
