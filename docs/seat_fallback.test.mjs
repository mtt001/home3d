import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seatApproachSteps} from './life_transition.js';
import {seatPose} from './fpv_seats.js';
import {createNav} from './fpv_nav.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('close seats turn in place without requiring a walk route',()=>{
 const nav=createNav(model,()=>model.furniture);
 for(const item of model.furniture.filter(f=>['chair','woodchair','foldchair','armchair','sofa','daybed','bed','futon'].includes(f.category))){
  for(const distance of [30,60]){
   const pose=seatPose(item),start={x:pose.x+distance,y:pose.y};
   const result=seatApproachSteps(nav,start,item,model).next();
   assert.equal(result.done,true);
   assert.equal(result.value,null,item.id+' at '+distance+' cm');
  }
 }
});
