import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNav} from './fpv_nav.js';
import {seatApproach,seatApproachSteps,advanceSeatSearch} from './life_transition.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('daybed search yields and preserves the complete route',()=>{
 const nav=createNav(model,()=>model.furniture),item=model.furniture.find(f=>f.id==='客廳-2');
 const start={x:640,y:300},steps=seatApproachSteps(nav,start,item,model);
 let ticks=0,result;
 do{let t=0;result=advanceSeatSearch(steps,3,()=>t++);ticks++;}while(!result.done);
 assert.ok(ticks>2,'search must yield before completing');
 assert.deepEqual(result.value,seatApproach(nav,start,item,model));
 assert.ok(result.value.length>0);
});
