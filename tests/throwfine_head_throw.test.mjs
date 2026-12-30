import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
const available=!!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
test('the head follows the throw within its angular limits',{skip:!available},async()=>{
  const {avatar,THREE:T,bone}=await load(),h=bone('head'),l=bone('upperarml'),r=bone('upperarmr');
  const v=new T.Vector3(),w=new T.Vector3(),q=new T.Quaternion(),target=new T.Vector3();
  for(const fps of [10,30,60]){
    const dt=1/fps;
    let last;
    for(let i=0;i<Math.ceil(2*fps);i++){
      const t=i*dt,phase=t<1.4?'ready':'throw',age=phase==='ready'?t:t-1.4;
      target.set(800+(phase==='ready'?25:-110),35,150);
      avatar.update({visible:true,x:800,z:250,yaw:0,dt,
        play:{phase,age,weight:1,bend:0,target},dogs:[]});
      avatar.root.updateMatrixWorld(true);
      h.getWorldQuaternion(q);v.set(0,0,1).applyQuaternion(q);
      const yaw=Math.atan2(v.x,v.z);
      r.getWorldPosition(v).sub(l.getWorldPosition(w));
      const chest=Math.atan2(v.z,-v.x);
      if(phase==='throw'){
        assert.ok(Math.abs(wrap(yaw-chest))<=65*Math.PI/180+.015,'neck angle');
        if(last!==undefined)assert.ok(Math.abs(wrap(yaw-last))/dt<=Math.PI+.03,'head speed');
      }
      last=yaw;
    }
  }
});
