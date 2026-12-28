import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createNav} from './fpv_nav.js';
import {seatApproach} from './life_transition.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('beside the armchair, approach its front before sitting',()=>{
 const nav=createNav(model,()=>model.furniture),chair=model.furniture.find(f=>f.id==='客廳-1');
 const start={x:825.9845921289678,y:136.67782992520338};
 const route=seatApproach(nav,start,chair,model);
 assert.ok(route?.length>1,'walk around the arm instead of snapping onto the seat');
 for(const p of route)assert.ok(nav.free(p.x,p.y));
 const end=route.at(-1),a=chair.angle;
 assert.ok(-(end.x-chair.x)*Math.sin(a)+(end.y-chair.y)*Math.cos(a)>chair.d/2);
});
