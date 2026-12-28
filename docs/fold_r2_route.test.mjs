import test from 'node:test';
import assert from 'node:assert/strict';
import {createOperator} from './life_camera.js';

test('a shot never travels through the balcony street',()=>{
  const inside=(x,z)=>x<0||x>100||z< -100;
  const op=createOperator({boxes:()=>[],inside});
  const base={dt:1/60,x:-80,z:0,head:172,yaw:0,walking:false,key:'takein:0',
    eye:{x:-80,y:160,z:100},aim:{x:-80,y:110,z:0}};
  op.tick({...base,key:null});
  const fixed={eye:{x:120,y:160,z:100},aim:{x:120,y:110,z:0}};
  for(let i=0;i<600;i++){
    op.tick({...base,x:120,key:'sleep:0',compose:()=>fixed});
    assert.ok(inside(op.shot.eye.x,op.shot.eye.z),'lens stayed in the flat');
  }
});
