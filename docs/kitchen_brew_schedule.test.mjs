import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createMorningBrew,MORNING_BREW_SECONDS} from './life_brew_schedule.js';
import {createPlans} from './activity_plan.js';
import {command} from './command_feedback.js';
import {coffeeCorner} from './kitchen_coffee.js';
import {setKitchenActivity,setBrewServed} from './kitchen_static.js';

const brew=[6.25,'brew','手沖咖啡'],coffee=[6.5,'coffee','喝咖啡'];
const at=Date.parse('2026-12-27T06:15:00+08:00');

test('only a completed scheduled brew advances to coffee until 06:30',()=>{
 const s=createMorningBrew();
 assert.equal(s.select(brew,at),brew);
 assert.equal(s.complete('brew',18,brew,at),false);
 assert.equal(s.select(brew,at+18000),brew,'a cancelled brew is incomplete');
 assert.equal(s.complete('brew',MORNING_BREW_SECONDS,brew,at+44000),true);
 assert.equal(s.select(brew,at+45000)[1],'coffee');
 assert.equal(s.select(brew,at+14*60000)[3].fromBrew,true);
 assert.equal(s.select(coffee,at+15*60000)[3].fromBrew,true,'the next row continues the same coffee');
 assert.equal(s.select(brew,at+86400000),brew,'tomorrow can brew again');
 s.reset();
 const asked=Object.assign([...brew],{asked:true});
 assert.equal(s.complete('brew',100,asked,at),false);
 assert.equal(s.select(asked,at),asked);
});

test('a final brew step waits for placement and a mid-cycle interruption is resumable',()=>{
 let now=at,starts=0;
 const fpv={active:true,ownerScene:null,ownerActivity:null,holdLife(){},
  stopOwner(){this.ownerScene=this.ownerActivity=null;},
  startScene(id){starts++;this.ownerScene=id;this.ownerActivity={id,t:0};
   return command('schedule-test-'+starts,id,t=>t.done());}};
 const plans=createPlans({fpv,stage:{dataset:{}},allowed:()=>true},{every:()=>1,stopEvery(){},now:()=>now});
 const tick=()=>{now+=200;plans.tick();};
 plans.go([{kind:'wash',label:'wash'},{kind:'brew',label:'brew'}]);tick();
 fpv.ownerActivity.t=14;tick();tick();
 assert.equal(fpv.ownerScene,'brew');
 fpv.ownerActivity.t=18;tick();
 assert.equal(plans.items[1].state,'now','last step must not finish at entry');
 fpv.stopOwner();tick();
 assert.equal(plans.items[1].state,'wait');
 assert.equal(plans.paused,true);
 assert.equal(starts,2,'no automatic restart after interruption');
 plans.actions.resume();tick();
 assert.equal(starts,3);
 fpv.ownerActivity.t=43.9;tick();
 assert.equal(plans.items[1].state,'now');
 fpv.ownerActivity.t=44;tick();
 assert.equal(plans.items[1].state,'done');
 assert.equal(plans.active,false);
});

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('served filter and remaining coffee stay on the counter after brew',{skip:!three},async()=>{
 const T=await import(pathToFileURL(three).href);
 setKitchenActivity(null);
 const corner=coffeeCorner(T),cone=corner.getObjectByName('brew-cone'),beaker=corner.getObjectByName('brew-beaker');
 assert.ok(cone&&beaker);
 const home=cone.position.clone();
 setKitchenActivity('brew');setBrewServed(1);
 assert.equal(cone.visible,false);
 setKitchenActivity('coffee');
 assert.equal(cone.visible,true);
 assert.ok(cone.position.distanceTo(home.clone().add(new T.Vector3(0,-13.4,15)))<.001);
 assert.equal(cone.getObjectByName('parked-wet-filter').visible,true);
 assert.equal(beaker.getObjectByName('parked-beaker-coffee').visible,true);
 setKitchenActivity('read');
 assert.ok(cone.position.distanceTo(home)>15);
 setKitchenActivity('brew');
 assert.ok(cone.position.distanceTo(home)<.001);
 assert.equal(cone.getObjectByName('parked-wet-filter').visible,false);
 setKitchenActivity(null);
});
