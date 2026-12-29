import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGear} from './journey_gear.js';

test('the fitted cap covers the scalp and locks under its crown',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load();
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  createJourneyGear({T,party:new T.Group(),avatar}).home();
  avatar.root.updateMatrixWorld(true);
  const cap=avatar.root.getObjectByName('hike-cap'),cloth=avatar.root.getObjectByName('outfit-baked');
  const inverse=cap.matrixWorld.clone().invert(),v=new T.Vector3();
  let checked=0;
  for(const part of cloth.userData.parts.filter(p=>/outfit-swept-(side-part|lock-)/.test(p.name))){
    for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++){
      cloth.getVertexPosition(i,v).applyMatrix4(cloth.matrixWorld).applyMatrix4(inverse);
      const az=Math.atan2(v.x/(.462*1.075),(v.z-.045)/(.444*1.075));
      const theta=Math.acos(Math.max(-1,Math.min(1,(v.y-.10)/.575)));
      if(theta>1.36-.13*Math.cos(az)||v.y<.10)continue;
      checked++;
      const radial=Math.hypot(v.x/(.462*1.075),(v.z-.045)/(.444*1.075));
      assert.ok(v.y<=.675+1e-4&&radial<=Math.sin(theta)**.78+1e-4,'hair crosses the crown');
    }
  }
  assert.ok(checked>0);
});
