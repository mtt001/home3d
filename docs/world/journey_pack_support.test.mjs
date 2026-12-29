import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGear,GEAR_HOOKS} from './journey_gear.js';

test('both shoulder straps bear on the pack hook',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load();
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60});
  const gear=createJourneyGear({T,party:new T.Group(),avatar});gear.home();
  const pack=gear.item('pack'),mesh=pack.mesh;
  mesh.updateMatrixWorld(true);
  const hook=new T.Vector3(...GEAR_HOOKS.pack),v=new T.Vector3();
  const straps=pack.source.geometry.userData.straps.filter(s=>s.steps===26);
  assert.equal(straps.length,2);
  for(const strap of straps){
    let distance=Infinity;
    for(let i=strap.start;i<strap.start+4*(strap.steps+1);i++){
      v.fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld);
      distance=Math.min(distance,v.distanceTo(hook));
    }
    assert.ok(distance<=1,'strap misses hook by '+distance+' cm');
  }
});
