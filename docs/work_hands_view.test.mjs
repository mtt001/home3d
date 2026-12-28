import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperator} from './life_camera.js';

// Review 12/28: washing up was filmed from so near that his hands, the plate and the sink
// were below the picture for the whole job.
test('at a counter his head and his hands are both in the picture, in a narrow room too',()=>{
  for(const aspect of [1376/1032,1032/1376])for(const room of [90,120,160,240]){
    const inside=(x,z)=>Math.abs(x)<room&&z<80&&z>-60;
    const op=createOperator({boxes:()=>[],inside});
    const far={eye:{x:0,y:170,z:70},aim:{x:0,y:110,z:0}};
    for(let i=0;i<240;i++)op.tick({dt:1/60,x:0,z:0,head:172,yaw:0,walking:false,key:'wash:0',surface:true,
      fresh:i===0,...far,others:[],tan:.74,aspect,compose:()=>far});
    const {eye:e,aim:a}=op.shot;
    const f=[a.x-e.x,a.y-e.y,a.z-e.z],l=Math.hypot(...f).valueOf();f.forEach((v,i)=>f[i]=v/l);
    const flat=Math.hypot(f[0],f[2]);
    for(const [name,p] of [['head',[0,160,0]],['hands',[0,100,-32]]]){
      const d=[p[0]-e.x,p[1]-e.y,p[2]-e.z],ahead=d[0]*f[0]+d[1]*f[1]+d[2]*f[2];
      const side=(d[0]*-f[2]+d[2]*f[0])/flat/(ahead*.74*aspect);
      const up=(d[0]*-f[0]*f[1]+d[1]*flat*flat+d[2]*-f[2]*f[1])/flat/(ahead*.74);
      assert.ok(ahead>0&&Math.abs(side)<.95&&up<1&&up>-.85,`${name} at ${side.toFixed(2)},${up.toFixed(2)} aspect ${aspect.toFixed(2)} room ${room}`);
    }
  }
});
