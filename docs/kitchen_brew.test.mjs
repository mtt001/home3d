import test from 'node:test';
import assert from 'node:assert/strict';
import {brewPlan,BREW_LENGTH} from './kitchen_brew.js';
import {coffeeCorner} from './kitchen_coffee.js';
import {setKitchenActivity} from './kitchen_static.js';
import {pathToFileURL} from 'node:url';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=path&&await import(pathToFileURL(path).href);
test('pour-over opens the jar, transfers grounds, blooms, pours and serves in order',()=>{
 assert.equal(BREW_LENGTH,44);
 assert.notDeepEqual(brewPlan(2.7).lid,brewPlan(2.7).jar);
 assert.ok(brewPlan(6.8).beans>.9);
 assert.ok(brewPlan(11).grind>.9);
 assert.ok(brewPlan(15.5).grounds>.9);
 assert.equal(brewPlan(22.3).level,0);
 assert.ok(brewPlan(22.85).bloom>.9);
 assert.ok(brewPlan(22.85).level>0);
 assert.ok(brewPlan(25).pour>.9);
 assert.ok(brewPlan(28).level>.5);
 assert.ok(Math.abs(brewPlan(33).cone[1]-.6)<1e-8);
 assert.ok(brewPlan(39).served>.9);
 let last=0;
 for(let t=0;t<=44;t+=.05){
  const p=brewPlan(t);
  assert.ok(p.level>=last-1e-9);last=p.level;
  for(const key of ['jar','lid','dose','cone','beaker'])assert.ok(p[key].every(Number.isFinite));
 }
 assert.deepEqual(brewPlan(100).beaker,brewPlan(44).beaker,'no looping or jump at the end');
});
test('static parts park and restore through interruption and rebuild', {skip:!T},()=>{
 const g=coffeeCorner(T);
 setKitchenActivity('brew');
 for(const name of ['brew-beans','brew-lid','brew-dose','brew-cone','brew-beaker'])
  assert.equal(g.getObjectByName(name).visible,false,name);
 const rebuilt=coffeeCorner(T);
 assert.equal(rebuilt.getObjectByName('brew-cone').visible,false);
 setKitchenActivity(null);
 for(const name of ['brew-beans','brew-lid','brew-dose','brew-cone','brew-beaker'])
  assert.equal(g.getObjectByName(name).visible,true,name);
});
test('one dog bowl stays out while he brews; the one under the coffee things is away', {skip:!T},()=>{
 const g=coffeeCorner(T);
 setKitchenActivity('brew');
 assert.equal(g.getObjectByName('parked-bowlA').visible,true);
 assert.equal(g.getObjectByName('parked-bowlB').visible,false);
 setKitchenActivity(null);
});
