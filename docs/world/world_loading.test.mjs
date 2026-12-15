import test from 'node:test';
import assert from 'node:assert/strict';
import {terrainPriority} from './world_loading.js';
import {World} from './world.js';
test('summit terrain precedes terrain behind the home',()=>{
 const home=[5,14],summit=[-100,-600,100,-400],behind=[-100,300,100,500];
 assert.ok(terrainPriority(summit,home)<terrainPriority(behind,home));
});
test('progress advances across budgeted updates and prioritizes summit',()=>{
 const built=[],root={add(){},remove(){}};
 const w=new World({root,context:{homeOverview:true,transform:{anchor:[5,14]}}});
 w.addLayer({id:'terrain',region:[{key:'behind',bounds:[-100,300,100,500]},
   {key:'summit',bounds:[-100,-600,100,-400]}],build(c,t){built.push(t.key);return {};},dispose(){}});
 w.setEnabled(true);let t=0;
 assert.equal(w.update(0,0,{budgetMs:1,now:()=>t++}),false);
 assert.equal(built[0],'summit');assert.equal(w.progress,.5);
 assert.equal(w.update(0,0),true);assert.equal(w.progress,1);
});
