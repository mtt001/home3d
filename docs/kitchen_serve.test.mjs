import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadDogMeal} from './kitchen_coffee.js';
import {serveLow,servePlaced,SERVE_FROM,SERVE_STOW} from './life_brew_schedule.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('dog meal: told to stop on the way, he has the dishes on the floor before he is up again',()=>{
  const pose={fromKitchen:true,carry:true,t:SERVE_FROM};
  assert.equal(serveLow(pose),0);
  for(let s=0;s<=SERVE_STOW;s+=1/60){
    const now={...pose,stow:s};
    if(serveLow(now)<.99&&s>SERVE_STOW*.55)assert.equal(servePlaced(now),1);
  }
  assert.equal(serveLow({...pose,stow:SERVE_STOW}),0);
});

test('dog meal: the dishes ride level on his hands from the counter to the floor, without a jump',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {station}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  await loadDogMeal();
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture),from=station('bowls',model.furniture,nav,nav.spawn()),
    p=station('feed',model.furniture,nav,from.end);
  const {avatar,THREE:T}=await load(),root=avatar.root;
  const q=new T.Quaternion(),up=new T.Vector3(),at=o=>root.worldToLocal(o.getWorldPosition(new T.Vector3()));
  let last=null;
  for(let f=Math.round(SERVE_FROM*60);f<=13*60;f++){
    const t=f/60;
    avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/60,life:{...p,id:'feed',fromKitchen:true,choreography:true,t,weight:1}});
    root.updateMatrixWorld(true);
    const dishes=[];root.traverse(o=>{if(o.name==='life-served-dish')dishes.push(o);});
    assert.equal(dishes.length,2);
    const now=dishes.map(at);
    dishes.forEach((d,i)=>{
      assert.ok(up.set(0,1,0).applyQuaternion(d.getWorldQuaternion(q)).y>.99,'level at '+t);
      const hand=at(root.getObjectByName(i?'PalmR':'PalmL'));
      // In his hands until the floor takes over: the wrist just behind and under the dish.
      if(t<10.4)assert.ok(Math.abs(Math.hypot(now[i].x-hand.x,now[i].y-hand.y,now[i].z-hand.z)-Math.hypot(9,2.6))<1,'hand on dish '+i+' at '+t);
      if(last&&f>SERVE_FROM*60+2)assert.ok(now[i].distanceTo(last[i])<=2.5,'dish '+i+' jumps at '+t);
    });
    last=now;
  }
  for(const d of last)assert.ok(Math.abs(d.y+root.position.y)<.2,'on the floor');
});

test('dog meal: the words for feeding start at the counter from the living room too, and a newer command leaves the meal ticket to itself',async()=>{
  const {dispatch,sequence}=await import('./nl_actions.js');
  const {parse}=await import('./nl_grammar.js');
  for(const text of ['餵狗','餵飯','準備狗狗的飯','兩隻狗吃飯'])assert.equal(parse(text).steps?.[0].kind,'meal',text);
  const calls=[],fpv={active:true,playOwner:{x:0,y:0},startScene:id=>{calls.push(id);return {state:'running'};}};
  dispatch(parse('餵狗').steps[0],{fpv,play:{runCommand:()=>assert.fail('the game supper, not the kitchen')},allowed:()=>true});
  assert.deepEqual(calls,['feed']);
  let kept=0,ended=0;
  sequence([{}],()=>({state:'running',supersede:()=>kept++,cancel:()=>ended++}))();
  assert.deepEqual([kept,ended],[1,0]);
});

const home=async()=>{
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  const {createNav}=await import('./fpv_nav.js');
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(m.furniture);
  return {m,nav:createNav(m,()=>m.furniture)};
};

test('dog meal: asked again once the dogs have finished, he makes a new meal; while they eat he carries on',async()=>{
  const {createLife,station,storyAt}=await import('./owner_life.js');
  const {m,nav}=await home();
  globalThis.window={addEventListener(){}};
  globalThis.document??={createElement:()=>({style:{},dataset:{},append(){},addEventListener(){},setAttribute(){}})};
  let end,yaw;
  const dogs=()=>[-13,14].map((side,j)=>({id:'狗-'+(j+1),state:'eat',speed:0,
    x:end.x+38*Math.sin(yaw)+side*Math.cos(yaw),y:end.y-38*Math.cos(yaw)+side*Math.sin(yaw)}));
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,stop(){},clock:()=>Date.parse('2026-12-27T10:00:00+08:00'),
    begin(id,options){const a=station(id,m.furniture,nav,nav.spawn(),options);if(id==='feed')({end,yaw}=a);a.path=[];return a;},
    getMealDogs:dogs});
  const until=ok=>{for(let i=0;i<2000&&!ok();i++){life.tick(.1,true,false);}assert.ok(ok(),life.scene+' '+life.meal);};
  assert.ok(life.ask('feed'));
  until(()=>life.meal==='serving'&&life.pose?.t>14);
  assert.ok(life.ask('feed'));
  assert.equal(life.meal,'serving','the meal under way goes on');
  until(()=>life.meal==='eaten');
  assert.ok(life.ask('feed'));
  assert.equal(life.scene,'bowls');
  assert.equal(life.meal,'making');
});

test('dog meal: the dogs keep out from under him on the way over, and are at their dishes before these are down',async()=>{
  const {station}=await import('./owner_life.js');
  const {makeDogBrain}=await import('./dog_brain.js');
  const {dishSpot}=await import('./life_companions.js');
  const {MEAL_SECONDS}=await import('./life_brew_schedule.js');
  const {m,nav}=await home();
  const counter=station('bowls',m.furniture,nav,nav.spawn());
  const meal=station('feed',m.furniture,nav,counter.end,{fromKitchen:true});
  const owner={id:'bowls',t:0,...counter.end,yaw:counter.yaw};
  const brain=makeDogBrain(m,structuredClone(m.furniture));
  brain.setLivingRoom({life:true,needs:true,ownerActivity:owner});
  const dt=1/30,to={...meal.end,yaw:meal.yaw};
  let near=Infinity;
  // Body line of a dog against the spot he stands on.
  const gap=p=>Math.min(...Array.from({length:13},(_,i)=>i*2.5-13).map(k=>
    Math.hypot(p.x+k*Math.cos(p.heading)-owner.x,p.y+k*Math.sin(p.heading)-owner.y)));
  for(;owner.t<MEAL_SECONDS;owner.t+=dt){if(owner.t>=35.2)owner.to=to;brain.update(dt);}
  // The step clear of the fridge, then the walk, at his pace.
  const a=counter.yaw,from=counter.end;
  const way=[{x:from.x+10*Math.cos(a)-22*Math.sin(a),y:from.y+10*Math.sin(a)+22*Math.cos(a)},
    ...meal.path.filter(q=>Math.hypot(q.x-from.x,q.y-from.y)>45)];
  Object.assign(owner,{id:'feed',serve:true,t:SERVE_FROM,x:to.x,y:to.y,yaw:to.yaw,carry:{...from}});
  for(const next of way)for(;;){
    const d=Math.hypot(next.x-owner.carry.x,next.y-owner.carry.y),k=Math.min(1,50*dt/(d||1));
    owner.carry={x:owner.carry.x+(next.x-owner.carry.x)*k,y:owner.carry.y+(next.y-owner.carry.y)*k};
    brain.update(dt);
    const at={x:owner.x,y:owner.y};Object.assign(owner,owner.carry);
    near=Math.min(near,...brain.poses.map(gap));
    Object.assign(owner,at);
    if(k===1)break;
  }
  delete owner.carry;
  for(;owner.t<10.4;owner.t+=dt)brain.update(dt);
  assert.ok(near>25,'nearest dog on the way '+near.toFixed(1));
  brain.poses.forEach((p,i)=>{
    const spot=dishSpot(to,i).point;
    assert.ok(Math.hypot(p.x-spot.x,p.y-spot.y)<18&&!p.speed,'dog '+i+' at '+p.x.toFixed(0)+','+p.y.toFixed(0));
  });
});
