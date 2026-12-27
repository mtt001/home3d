import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import * as lifeModule from './owner_life.js';
import {createMorningBrew,MORNING_BREW_SECONDS} from './life_brew_schedule.js';
import {createPlans} from './activity_plan.js';
import {command} from './command_feedback.js';
import {coffeeCorner} from './kitchen_coffee.js';
import {setKitchenActivity,setBrewServed,setBrewOnPlate,setBrewMugTaken} from './kitchen_static.js';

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
 setKitchenActivity('brew');setBrewOnPlate(true);setBrewServed(1);
 assert.equal(cone.visible,false);
 setKitchenActivity('coffee');
 assert.equal(cone.visible,true);
 assert.ok(cone.position.distanceTo(home.clone().add(new T.Vector3(12,-13.4,-19)))<.001);
 assert.equal(cone.getObjectByName('parked-wet-filter').visible,true);
 assert.equal(beaker.getObjectByName('parked-beaker-coffee').visible,true);
 const mug=corner.getObjectByName('parked-brew-mug'),fill=corner.getObjectByName('parked-brew-cup-fill');
 assert.ok(mug&&fill);
 assert.equal(mug.visible,true);
 setBrewMugTaken(true);
 assert.equal(mug.visible,false);
 assert.equal(fill.visible,false);
 setBrewMugTaken(false);
 assert.equal(mug.visible,true);
 assert.equal(fill.visible,true);
 setKitchenActivity('coffee');
 assert.equal(mug.visible,true,'other coffee stations leave the brewed mug parked');
 setKitchenActivity('read');
 assert.ok(cone.position.distanceTo(home)>15);
 setKitchenActivity('brew');
 assert.ok(cone.position.distanceTo(home)<.001);
 assert.equal(cone.getObjectByName('parked-wet-filter').visible,false);
 setKitchenActivity(null);
});

test('live life advances after arrival, keeps coffee at 06:30 and skips an interrupted brew',()=>{
 const {createLife,storyAt}=lifeModule;
 const savedDoc=globalThis.document,savedWindow=globalThis.window;
 globalThis.document={createElement:()=>({style:{}})};
 globalThis.window={addEventListener(){}};
 try{
  for(const cancelAt of [null,18]){
   let now=at,starts=[];
   const life=createLife({host:{append(){},dataset:{}},clock:()=>now,select:storyAt,stop(){},
    begin(id,options){starts.push({id,options});return {id,path:[],end:{x:0,y:0},yaw:0,height:82};}});
   life.open();
   for(let i=0;i<=15*60*10;i++){
    now=at+i*100;
    life.tick(.1,true,false);
    if(cancelAt!==null&&i===cancelAt*10){life.cancel();life.open();}
   }
   assert.equal(starts.filter(x=>x.id==='brew').length,1,'no repeat brew');
   if(cancelAt===null){
    assert.deepEqual(starts.map(x=>x.id),['brew','coffee']);
    assert.equal(starts[1].options.fromBrew,true);
    assert.equal(life.pose.id,'coffee');
   }else{
    assert.equal(starts[1].id,'read');
    assert.ok(!starts.some(x=>x.id==='coffee'),'no served coffee after cancellation');
   }
   life.reset();
  }
 }finally{globalThis.document=savedDoc;globalThis.window=savedWindow;}
});

test('the brewed mug meets its counter support and returns before release on a mid-sip cancel',{skip:!three},async()=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const {station}=lifeModule;
 const {createNav}=await import('./fpv_nav.js');
 const {applyKitchenPhoto}=await import('./kitchen_photo.js');
 const {readFileSync}=await import('node:fs');
 const {cupRest,atCounter}=await import('./life_saucer.js');
 const {avatar,THREE:T}=await load();
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture);
 const spot=station('coffee',model.furniture,nav,nav.spawn(),{fromBrew:true});
 assert.ok(spot);
 const savedDoc=globalThis.document,savedWindow=globalThis.window;
 globalThis.document={createElement:()=>({style:{}})};
 globalThis.window={addEventListener(){}};
 let now=at;
 const life=lifeModule.createLife({host:{append(){},dataset:{}},clock:()=>now,select:lifeModule.storyAt,
  stop(){},begin(id,options){return {...spot,id,fromBrew:!!options?.fromBrew,path:[]};}});
 const tick=()=>{now+=1000/30;life.tick(1/30,true,false);};
 life.open();
 for(let i=0;i<1500&&life.pose?.id!=='coffee';i++)tick();
 const pose=life.pose;
 assert.equal(pose?.id,'coffee');
 assert.equal(pose.fromBrew,true);
 assert.ok(atCounter(pose));
 assert.ok(cupRest(pose).every(Number.isFinite));
 const a=spot.anchor.angle||0;
 const expected=new T.Vector3(spot.anchor.x-12*Math.cos(a)-20*Math.sin(a),spot.height+5,
  spot.anchor.y+12*Math.sin(a)-20*Math.cos(a));
 const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/30};
 let prev,peak=0,restGap=Infinity,returned=false;
 try{
 for(let f=0;f<=360;f++){
  tick();
  if(f===105)life.cancel();
  const current=life.pose;
  if(!current){returned=true;break;}
  avatar.update({...opts,life:current});
  const center=avatar.root.getObjectByName('life-brew-mug-center');
  assert.ok(center);
  const p=center.getWorldPosition(new T.Vector3());
  if(prev)peak=Math.max(peak,p.distanceTo(prev));
  if(f===0||current.coffeeExit?.remaining===0){restGap=Math.min(restGap,p.distanceTo(expected));
   assert.ok(p.distanceTo(expected)<1.5,'mug misses counter support '+p.distanceTo(expected));}
  prev=p;
 }
 assert.ok(returned,'cancel must release the pose');
 assert.ok(restGap<1.5);
 assert.ok(peak<4,'mug jumps '+peak);
 }finally{life.reset();globalThis.document=savedDoc;globalThis.window=savedWindow;}
});
