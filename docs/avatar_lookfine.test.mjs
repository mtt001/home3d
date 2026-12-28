import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {STRETCH,standPose,movePose} from './avatar_exercise.js';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);

test('the raised sleeve flares gradually from the rib seam instead of hanging off a narrow stem',{skip},async t=>{
  const {avatar,THREE:T,bone}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const pose=movePose(standPose(),STRETCH.find(m=>m.id==='reach'),6);
  for(let i=0;i<60;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose}});
  avatar.root.updateMatrixWorld(true);
  for(const side of ['l','r']){
    const start=mesh.userData.parts.find(p=>p.name.endsWith('continuous-sleeve-'+side)).vertexStart;
    const shoulder=bone('upperarm'+side).getWorldPosition(new T.Vector3());
    const out=shoulder.clone().sub(bone('torso').getWorldPosition(new T.Vector3())).setY(0).normalize();
    // Follow the strip sewn to the lowest middle point of the armhole.
    const bind=mesh.geometry.attributes.position;
    let j=0;
    for(let i=1;i<18;i++)if(bind.getY(start+i)<bind.getY(start+j)||
      bind.getY(start+i)===bind.getY(start+j)&&Math.abs(bind.getZ(start+i))<Math.abs(bind.getZ(start+j)))j=i;
    const lateral=k=>mesh.getVertexPosition(start+k*18+j,new T.Vector3()).applyMatrix4(mesh.matrixWorld).sub(shoulder).dot(out);
    const span=lateral(10)-lateral(0),mid=lateral(5)-lateral(0);
    t.diagnostic(side+' rib to sleeve '+span.toFixed(2)+' cm, halfway '+mid.toFixed(2));
    assert.ok(span>3&&mid>.44*span&&mid<.9*span,'abrupt ledge below the sleeve');
  }
});
