import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGear,gearState} from './journey_gear.js';

test('a walk without a dressing sequence starts wearing its gear',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},()=>{
  assert.deepEqual(gearState([{type:'outdoor-route'}],{segment:0,t:0}),{pack:true,cap:true});
});

test('loaded outfit is visible on the first outdoor frame',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),party=new T.Group();
  const gear=createJourneyGear({T,party,avatar}),segments=[{type:'outdoor-route'}],s={segment:0,t:0};
  avatar.setGear(gearState(segments,s));
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  avatar.root.updateMatrixWorld(true);
  gear.render(segments,s,{x:0,z:0,yaw:0});
  for(const n of ['pack','cap']){
    assert.equal(gear.item(n).source.visible,true,n);
    assert.equal(gear.item(n).mesh.visible,false,n);
  }
});
