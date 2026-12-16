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
test('core updates skip lazy layers and build nearest tiles first',()=>{
 const built=[],root={add(){},remove(){}};
 const w=new World({root,context:{transform:{anchor:[0,0]}}});
 w.addLayer({id:'roads',region:[{key:'far',bounds:[500,0,600,100]},{key:'near',bounds:[0,0,50,50]}],
   build(c,t){built.push('roads:'+t.key);return {};},dispose(){}});
 w.addLayer({id:'lanes',lazy:true,region:[0,0,10,10],build(){built.push('lanes');return {};},dispose(){}});
 w.setEnabled(true);
 assert.equal(w.update(0,0,{core:true}),true);
 assert.deepEqual(built,['roads:near','roads:far']);assert.equal(w.progress,1);
 assert.equal(w.update(0,0,{core:true}),true);assert.equal(built.length,2);
 assert.equal(w.update(0,0),true);assert.deepEqual(built.slice(2),['lanes']);
});
