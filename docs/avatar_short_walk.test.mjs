import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {drawnFeet} from '../tools/home_jump_fixture.mjs';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('short free walk keeps a planted sole above the floor',{skip:!three},async t=>{
 const {avatar,THREE:T,feet}=await load(),soles=drawnFeet(T,avatar,feet);
 let at=0,peak=0,depth=0,anchor=[null,null],slide=0;
 for(let i=0;i<150;i++){
  const d=Math.max(0,Math.min(100,(i-20)*100/90));
  avatar.update({x:d,z:0,yaw:Math.PI/2,walking:i>=20&&i<110,freeWalk:true,walkDistance:d,visible:true,dt:1/60});
  avatar.root.updateMatrixWorld(true);
  for(let s=0;s<2;s++){
   const c=soles.contact(s),p=c.point;
   depth=Math.max(depth,-p.y);
   if(p.y<=.5){anchor[s]??={index:c.index,point:p.clone()};const fixed=soles.point(s,anchor[s].index);const delta=Math.hypot(fixed.x-anchor[s].point.x,fixed.z-anchor[s].point.z);if(delta>slide){slide=delta;at=i;}}
   else anchor[s]=null;
  }
 }
 t.diagnostic('depth '+depth.toFixed(2)+' cm, planted slide '+slide.toFixed(2)+' cm at '+at);
 assert.ok(depth<1,'sole below floor');assert.ok(slide<5,'planted step slides');
});
