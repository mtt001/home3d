import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNav} from './fpv_nav.js';
import {findPath} from './fpv_path.js';
import * as motion from './fpv_route.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Review 12/29: arriving for the family photo his whole body turned 34 degrees in one frame.
test('from a walk straight into a job his body, chest and hips come round, they do not jump',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T,bone}=await load(), model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture), near=(x,y)=>nav.nearestFree({x,y});
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))*180/Math.PI, l=new T.Vector3(), r=new T.Vector3(), h=new T.Vector3();
  for(const [a,b] of [[near(700,400),near(20,600)],[near(640,330),near(280,600)],[near(20,600),near(780,330)]])for(const at of [.3,.45,.6,.75]){
    let p={...a},yaw=0,body=0,speed=0,travel=0,route=findPath(nav,p,b),since=-1,last=null;
    const total=route.reduce((s,n,i)=>s+Math.hypot(n.x-(i?route[i-1]:p).x,n.y-(i?route[i-1]:p).y),0);
    avatar.hide();
    for(let f=0;f<60*20&&since<45;f++){
      const going=travel<total*at;
      if(going){
        const s=motion.steerRoute(p,route,{yaw,facing:-avatar.root.rotation.y,speed,maxSpeed:150,dt:1/60,brakeAtEnd:true,preservePath:false,nav});
        const n=motion.consumeRoute(p,route,s.distance);
        travel+=Math.hypot(n.x-p.x,n.y-p.y);p={x:n.x,y:n.y};yaw=s.yaw;body=s.bodyYaw??s.yaw;speed=s.speed;
      }else since++;
      avatar.update({x:p.x,z:p.y,yaw:body,walking:going,floorWalk:going,freeWalk:true,visible:true,dt:1/60,walkDistance:travel,time:f/60,
        ahead:going&&route.length?motion.headingAhead(p,route,45,true):null,...going?{}:{play:{reaches:[],lean:0}}});
      avatar.root.updateMatrixWorld(true);
      bone('upperarml').getWorldPosition(l);bone('upperarmr').getWorldPosition(r);bone('hips').getWorldPosition(h);
      const now={root:avatar.root.rotation.y,chest:Math.atan2(r.z-l.z,r.x-l.x),y:h.y,x:h.x,z:h.z};
      if(last&&since>=0){
        const note=`${since} frames after ${at}`;
        assert.ok(Math.abs(wrap(now.root-last.root))<6.5,`body ${wrap(now.root-last.root).toFixed(1)} deg, ${note}`);
        assert.ok(Math.abs(wrap(now.chest-last.chest))<12,`chest ${wrap(now.chest-last.chest).toFixed(1)} deg, ${note}`);
        assert.ok(Math.abs(now.y-last.y)<2,`hips ${(now.y-last.y).toFixed(1)} cm up, ${note}`);
        assert.ok(Math.hypot(now.x-last.x,now.z-last.z)<4,`hips ${Math.hypot(now.x-last.x,now.z-last.z).toFixed(1)} cm aside, ${note}`);
      }
      last=now;
    }
    assert.ok(since>=45);
  }
});
