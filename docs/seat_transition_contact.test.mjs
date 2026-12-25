import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {inspect} from './hand_contact_geometry.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('hands clear trouser surfaces throughout sitting and rising', {skip}, async()=>{
  const {avatar,THREE:T}=await load();
  avatar.setGear({pack:false,cap:false});
  avatar.hide();
  const base={x:0,y:0,z:0,yaw:0,visible:true,dt:1/30,seatOffset:0};
  for(let i=0;i<60;i++)avatar.update(base);
  let crossings=0;
  for(let f=0;f<=210;f++){
    avatar.update({...base,seated:f>=30&&f<165});
    const {hands}=inspect(T,avatar.root,['l','r']);
    crossings+=hands.l.crossings+hands.r.crossings;
    assert.equal(hands.l.crossings+hands.r.crossings,0,'frame '+f);
  }
  assert.equal(crossings,0);
});
