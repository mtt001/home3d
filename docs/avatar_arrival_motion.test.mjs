import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {steerRoute, consumeRoute} from './fpv_route.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('an ordinary floor walk eases the drawn hips over the final step', {skip}, async()=>{
  const {avatar,THREE:T,bone}=await load(),dt=1/60;
  const hip=()=>bone('upperlegl').getWorldPosition(new T.Vector3())
    .add(bone('upperlegr').getWorldPosition(new T.Vector3())).multiplyScalar(.5);
  avatar.hide();
  for(let i=0;i<90;i++)avatar.update({x:0,z:0,yaw:0,visible:true,dt});
  const route=Array.from({length:113},(_,i)=>({x:0,y:-4*(i+1)}));
  let p={x:0,y:0},speed=0,distance=0;
  const drawn=[];
  for(let i=0;i<400&&route.length;i++){
    const plan=steerRoute(p,route,{yaw:0,facing:0,speed,maxSpeed:150,dt,brakeAtEnd:true});
    speed=plan.speed;
    const next=consumeRoute(p,route,plan.distance);
    distance+=Math.hypot(next.x-p.x,next.y-p.y);p=next;
    avatar.update({x:0,z:-distance,yaw:0,walking:true,walkDistance:distance,visible:true,dt});
    drawn.push(hip());
  }
  assert.equal(route.length,0);
  const travel=(a,b)=>drawn[a].distanceTo(drawn[b]);
  const last=drawn.length-1;
  assert.ok(travel(60,72)>24, 'the middle of the walk retains its speed');
  const end=travel(last-12,last);
  assert.ok(end<19, `drawn hips travel ${end.toFixed(1)} cm in the final 0.2 s`);
});
