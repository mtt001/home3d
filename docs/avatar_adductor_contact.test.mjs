import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {MOBILITY,makePose,movePose} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('adductor stretch rests each hand on its own thigh', {skip},async t=>{
  const {avatar,bone,THREE:T}=await load(),move=MOBILITY.find(m=>m.id==='adductor'),p=makePose();
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  let gap=Infinity,contact=0,down=1,count=0;
  for(let i=-40;i<=310;i++){
    const sec=Math.max(0,i)/60;movePose(p,move,sec);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,exercise:{pose:p}});
    if(i<0||sec<3.5||sec>4.8)continue;
    const l=at('palml'),r=at('palmr');gap=Math.min(gap,l.distanceTo(r));count++;
    for(const s of ['l','r']){
      const hip=at('upperleg'+s),knee=at('lowerleg'+s),palm=at('palm'+s),tip=at('fingers'+s);
      const axis=knee.clone().sub(hip),point=hip.clone().addScaledVector(axis,.64);
      contact=Math.max(contact,palm.distanceTo(point));
      down=Math.min(down,tip.clone().sub(palm).normalize().dot(axis.normalize()));
    }
  }
  t.diagnostic(`frames ${count}, min hand separation ${gap.toFixed(2)} cm, max thigh distance ${contact.toFixed(2)} cm, finger alignment ${down.toFixed(2)}`);
  assert.ok(count>30);
  assert.ok(gap>22,'hands gather in front of the pelvis');
  assert.ok(contact<20&&down>.55,'hands should lie along the thighs');
});
