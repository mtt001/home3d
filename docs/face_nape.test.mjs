import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE;
test('nape skin, skull and hair fringe meet with a continuous normal, pigment and roughness',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  avatar.root.updateMatrixWorld(true);
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const fit=bone('head').getObjectByName('head-fit');
  const toFit=fit.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const {position,normal,color,aRough}=mesh.geometry.attributes;
  const sample=(name,height)=>{
    const p=mesh.userData.parts.find(x=>x.name==='outfit-'+name);
    let min=Infinity, result;
    for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++){
      const xyz=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(toFit);
      if(xyz.z>-.20)continue;
      const error=Math.hypot(xyz.x,xyz.y-height);
      if(error>=min)continue;
      min=error;
      result={normal:new T.Vector3().fromBufferAttribute(normal,i),
        rgb:new T.Vector3().fromBufferAttribute(color,i),rough:aRough.getX(i)};
    }
    assert.ok(min<.065,'missing posterior surface '+name);
    return result;
  };
  const neck=sample('neck',-.26);
  for(const name of ['swept-side-part','oval-face']){
    const edge=sample(name,-.24);
    assert.ok(edge.normal.angleTo(neck.normal)<.12,name+' shading break');
    assert.ok(edge.rgb.distanceTo(neck.rgb)<.02,name+' pigment band');
    assert.ok(Math.abs(edge.rough-neck.rough)<.03,name+' sheen break');
  }
  const mid=sample('neck',-.53), low=sample('neck',-.80);
  assert.ok(neck.rgb.y<mid.rgb.y && mid.rgb.y<low.rgb.y,'soft shadow fades toward collar');
});
