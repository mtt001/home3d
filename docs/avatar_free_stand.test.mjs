import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
test('free standing knee follows the hip–ankle plane', {skip:!process.env.HOME3D_THREE_MODULE},async t=>{
 const {avatar,THREE:T,bone}=await load(),v=()=>new T.Vector3();
 for(let i=0;i<90;i++)avatar.update({x:0,z:0,yaw:0,visible:true,freeWalk:true,time:i/30,dt:1/30});
 avatar.root.updateMatrixWorld(true);
 const at=n=>bone(n).getWorldPosition(v()),side=at('upperlegl').sub(at('upperlegr')).setY(0).normalize();
 for(const s of ['l','r']){
  const h=at('upperleg'+s),k=at('lowerleg'+s),a=at('foot'+s),d=a.clone().sub(h);
  const off=k.clone().sub(h.clone().addScaledVector(d,k.clone().sub(h).dot(d)/d.lengthSq()));
  const flex=180-k.clone().sub(h).angleTo(k.clone().sub(a))*180/Math.PI;
  t.diagnostic(s+' flex '+flex.toFixed(2)+' lateral '+off.dot(side).toFixed(2));
  assert.ok(Math.abs(off.dot(side))<1);
  if(s==='r')assert.ok(flex<27&&flex>8);
 }
 assert.ok(Math.abs(at('upperlegl').y-at('upperlegr').y)>=1.5);
});
