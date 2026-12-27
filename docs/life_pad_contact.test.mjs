import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('the scrolling palm stays near the tablet edge',{skip:!three},async t=>{
 const {avatar,bone,THREE:T}=await load();
 let low=Infinity;
 for(let i=0;i<230;i++){
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,life:{id:'pad',t:i/60,weight:1,choreography:true}});
  if(i<180||i>190)continue;
  avatar.root.updateMatrixWorld(true);
  const pad=avatar.root.getObjectByName('life-pad');
  const p=pad.worldToLocal(bone('palmr').getWorldPosition(new T.Vector3()));
  low=Math.min(low,p.y);
 }
 t.diagnostic('lowest palm in tablet frame '+low.toFixed(2)+' cm');
 assert.ok(low>-7.5,'palm must reach the lower edge');
});
