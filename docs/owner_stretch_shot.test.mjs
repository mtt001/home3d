import test from 'node:test';
import assert from 'node:assert/strict';
import {direct} from './owner_life.js';

test('stretch shots stand far enough back for both raised hands',()=>{
  const view={dx:0,dz:200,y:165,targetX:0,targetZ:0,targetY:100};
  for(let t=13;t<44;t+=1){
    const v=direct(view,{x:0,y:0},[],{id:'stretch',t,weight:1,yaw:0});
    assert.ok(Math.hypot(v.dx,v.dz)>=170,'radius at '+t);
    assert.ok(v.targetY>=105,'aim at '+t);
  }
});
