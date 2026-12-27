import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperator} from './life_camera.js';
test('fridge uses a side view throughout the cycle without repeated cuts',()=>{
 const op=createOperator({boxes:()=>[]}),eye={x:0,y:170,z:240},aim={x:0,y:110,z:0};
 let cuts=0,side=0,forward=0;
 for(let i=0;i<14*60;i++){
  const result=op.tick({dt:1/60,x:0,z:0,head:172,yaw:Math.PI,walking:false,key:'fridge:0',eye,aim,tan:.74,aspect:.83});
  if(result==='cut')cuts++;
  if(i===13*60){side=op.shot.eye.x;forward=-op.shot.eye.z;}
 }
 console.log({side,forward,cuts});
 assert.ok(side< -80&&Math.abs(forward)<65,'profile from the clear side of the door');
 assert.ok(cuts<=1,'one composed shot');
});
