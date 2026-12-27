import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=process.cwd(), imp=p=>import(pathToFileURL(root+'/'+p).href);
const {juicePlan,JUICE_SECONDS}=await imp('docs/kitchen_juice.js');
const {station}=await imp('docs/owner_life.js');
const {createNav}=await imp('docs/fpv_nav.js');
const {applyKitchenPhoto}=await imp('docs/kitchen_photo.js');
const {parse}=await imp('docs/nl_grammar.js');
test('juice commands, route and sequence',()=>{
 const model=JSON.parse(readFileSync(root+'/docs/model.json'));applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 console.log('station',JSON.stringify({end:spot?.end,yaw:spot?.yaw,steps:spot?.path?.length}));
 assert.ok(spot);assert.equal(spot.lasts,JUICE_SECONDS);
 for(const phrase of ['打果汁','做果汁','喝果汁','打香蕉牛奶'])assert.notEqual(parse(phrase)?.steps?.[0]?.kind,'juice',phrase+' is withheld until his wrist is right');
 const p=juicePlan(25);assert.ok(p.blend>0&&p.milkFill===1&&p.pieces===1);
 assert.equal(juicePlan(0).blend,0);assert.equal(juicePlan(52).blend,0);
 for(let i=0;i<=52*60;i++)for(const k of ['beaker','blender','fruit','milk','glass']){
  const a=juicePlan(i/60)[k],b=juicePlan((i+1)/60)[k];
  assert.ok(a.every(Number.isFinite));assert.ok(Math.hypot(...a.slice(0,3).map((x,j)=>x-b[j]))<2, k+' jump '+i);
 }
});
test('avatar contact motion and interrupted exits',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {load}=await imp('tools/motion_fixture.mjs'),{sculptedHands}=await imp('tools/hands_fixture.mjs');
 const {THREE:T,avatar,bone}=await load(),hands=await sculptedHands(T,avatar.root);
 const model=JSON.parse(readFileSync(root+'/docs/model.json'));applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life:{...spot,id:'juice',choreography:true,t:0,weight:1}});
 await new Promise(r=>setTimeout(r,10));
 const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60};
 const peaks={},note=(k,n,t,run)=>{if(!peaks[k]||n>peaks[k].n)peaks[k]={n:+n.toFixed(3),t:+t.toFixed(3),run}};
 for(const stop of [null,2.5,4.5,8,10.5,16,20.5,26,33,37,42.5,48.5]){
  for(let i=0;i<30;i++)avatar.update({...opts,life:null});
  const life={...spot,id:'juice',choreography:true},prev={};
  function step(t,run){
   avatar.update({...opts,life});hands.update(life,1/60,false,avatar.root.userData.juiceThumb);
   avatar.root.userData.juicePost?.(life);
   avatar.root.updateMatrixWorld(true);
   for(const side of ['L','R']){
    const b=bone('palm'+side.toLowerCase()),p=b.getWorldPosition(new T.Vector3()),q=b.getWorldQuaternion(new T.Quaternion());
    if(prev[side]){note(side+' hand cm/frame',p.distanceTo(prev[side].p),t,run);note(side+' hand deg/frame',q.angleTo(prev[side].q)*180/Math.PI,t,run);}
    prev[side]={p,q};
    const prop=avatar.root.getObjectByName(side==='L'?'life-juice-beaker':'life-juice-blender');
    if(prop&&side==='L'&&t>5&&t<48&&run==='full')note('left palm to beaker centre cm',p.distanceTo(prop.localToWorld(new T.Vector3(3,7,0))),t,run);
   }
  }
  const end=stop??52;
  for(let f=0;f<=Math.round(end*60);f++){
   life.t=f/60;life.weight=1;step(life.t,stop===null?'full':'stop '+stop);
  }
  if(stop!==null)for(let f=1;f<=90;f++){life.stow=f/60;step(end+f/60,'stop '+stop);}
 }
 console.log('motion measurements',JSON.stringify(peaks));
 for(const side of ['L','R'])assert.ok(peaks[side+' hand cm/frame'].n<=15,'hand step exceeds 15 cm');
});
test('juice props use plan coordinates with a nonzero scene origin',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {load}=await imp('tools/motion_fixture.mjs');
 const {THREE:T,avatar}=await load(),model=JSON.parse(readFileSync(root+'/docs/model.json'));applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 const life={...spot,id:'juice',choreography:true,t:0,weight:1};
 avatar.update({x:spot.end.x-500,z:spot.end.y-300,yaw:spot.yaw,visible:true,dt:1/60,life});
 await new Promise(r=>setTimeout(r,15));
 avatar.update({x:spot.end.x-500,z:spot.end.y-300,yaw:spot.yaw,visible:true,dt:1/60,life});
 avatar.root.updateMatrixWorld(true);
 const p=avatar.root.getObjectByName('life-juice-beaker').getWorldPosition(new T.Vector3());
 const a=spot.anchor.angle||0,expected=new T.Vector3(spot.anchor.x-500+23*Math.cos(a)-12*Math.sin(a),spot.height,spot.anchor.y-300+23*Math.sin(a)+12*Math.cos(a));
 assert.ok(p.distanceTo(expected)<.01,JSON.stringify({actual:p.toArray(),expected:expected.toArray()}));
});
test('a chained juice round waits for placement and a repeated command starts again',{skip:'打果汁 is withheld until his wrist is right'},async()=>{
 const {createPlans}=await imp('docs/activity_plan.js');
 const calls=[],fpv={active:true,ownerScene:null,ownerActivity:null,playOwner:{x:0,y:0},holdLife(){},
  stopOwner(){this.ownerScene=this.ownerActivity=null;},
  startScene(id){calls.push(id);this.ownerScene=id;this.ownerActivity={id,t:0};return {state:'done'};}};
 let time=0;
 const ctx={fpv,stage:{dataset:{}},allowed:()=>true,brain:()=>null,play:{game:{}}};
 const plans=createPlans(ctx,{every:()=>1,stopEvery(){},now:()=>time});
 const tick=()=>{time+=200;plans.tick();};
 const step=parse('打果汁').steps[0],next=parse('看書').steps[0];
 plans.go([step,next]);
 for(let i=0;i<30;i++){fpv.ownerActivity.t=i;tick();}
 assert.deepEqual(calls,['juice']);
 for(let i=30;i<=52;i++){fpv.ownerActivity.t=i;tick();}
 for(let i=0;i<5;i++)tick();
 assert.deepEqual(calls,['juice','read']);
 plans.cancel();plans.go([step]);plans.go([step]);
 assert.deepEqual(calls.slice(-2),['juice','juice']);plans.cancel();
});
