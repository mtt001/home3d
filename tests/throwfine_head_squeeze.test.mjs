import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const available=!!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
test('squeezing keeps the head upright without following a dog behind',{skip:!available},async()=>{
  const {avatar,THREE:T,bone}=await load(),head=bone('head'),l=bone('upperarml'),r=bone('upperarmr');
  const v=new T.Vector3(),w=new T.Vector3(),target=new T.Vector3(),q=new T.Quaternion();
  for(const fps of [10,30,60]){
    let last;
    for(let i=0;i<3*fps;i++){
      const age=i/fps,a=age*3;
      target.set(800+100*Math.sin(a),30,250-100*Math.cos(a));
      avatar.update({visible:true,x:800,z:250,yaw:0,dt:1/fps,
        play:{phase:'tease',age,weight:Math.min(1,age/.35),bend:0,target},dogs:[{x:target.x,y:target.z}]});
      avatar.root.updateMatrixWorld(true);
      head.getWorldQuaternion(q);v.set(0,0,1).applyQuaternion(q);
      const yaw=Math.atan2(v.x,v.z);
      v.set(1,0,0).applyQuaternion(q);
      assert.ok(Math.abs(Math.asin(Math.max(-1,Math.min(1,v.y))))<=6*Math.PI/180+.02,'side tilt');
      r.getWorldPosition(v).sub(l.getWorldPosition(w));
      const chest=Math.atan2(v.z,-v.x);
      assert.ok(Math.abs(wrap(yaw-chest))<=65*Math.PI/180+.02,'neck angle');
      if(last!==undefined)assert.ok(Math.abs(wrap(yaw-last))*fps<=150*Math.PI/180+.04,'head speed');
      last=yaw;
    }
  }
});
