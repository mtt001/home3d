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
