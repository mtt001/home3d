import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mealPlan} from './kitchen_dogmeal.js';
import {MEAL_SPOT as S,dishFood,loadDogMeal} from './kitchen_coffee.js';
import {MEAL_SECONDS,STOW} from './life_brew_schedule.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

test('dog meal: each thing is taken from and put back to its own place, without a jump',()=>{
  let last=mealPlan(0);
  for(let f=1;f<=MEAL_SECONDS*60;f++){
    const p=mealPlan(f/60);
    for(const i of [0,1])assert.ok(far(p.grips[i],last.grips[i])<=1.5,`hand ${i} at ${f/60}`);
    last=p;
  }
  for(const [name,from,to,side] of [['chicken',2,18,0],['lid',20.3,32.8,0],['scissors',3.6,18,1],['jar',22.2,31.2,1]]){
    assert.ok(far(mealPlan(from).grips[side],S[name])<.1,name+' is taken where it stands');
    const rest=name==='chicken'?[S.chicken[0],S.chicken[1]-3.5,S.chicken[2]]:S[name];
    assert.ok(far(mealPlan(to).grips[side],rest)<.1,name+' is put back');
  }
});

test('dog meal: an early stop carries what is held home first',()=>{
  for(const t of [3,8,14,21,25,28,32]){
    const before=mealPlan(t),end=mealPlan(t,STOW);
    for(const [name,h] of Object.entries(before.holds)){
      if(h<1)continue;
      const side=name==='chicken'||name==='lid'?0:1;
      const rest=name==='chicken'?[S.chicken[0],S.chicken[1]-(5.5-before.below),S.chicken[2]]:S[name];
      assert.ok(far(end.grips[side],rest)<.1,`${name} stopped at ${t}`);
    }
    assert.equal(end.lean,0);
    let last=before;
    for(let f=1;f<=STOW*60;f++){
      const p=mealPlan(t,f/60);
      for(const i of [0,1])assert.ok(far(p.grips[i],last.grips[i])<=1.8,`hand ${i} stopping at ${t}`);
      last=p;
    }
  }
});

test('dog meal: the dishes are filled by the scissors and the jar, and end like the parked pair',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {station}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  await loadDogMeal();
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture),p=station('bowls',model.furniture,nav,nav.spawn());
  const {avatar}=await load(),root=avatar.root;
  const count=t=>{
    avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/30,life:{...p,id:'bowls',t,weight:1}});
    return ['pieces','kibble'].map(n=>root.getObjectByName('life-meal-'+n).count);
  };
  const want=['chicken','kibble'].map(k=>2*dishFood(0,0).filter(b=>b.kind===k).length);
  assert.deepEqual(count(1),[0,0]);
  assert.deepEqual(count(17),[want[0],0]);
  assert.deepEqual(count(MEAL_SECONDS),want);
});

test('dog meal: the fingers stay on what they hold and clear of the dishes',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {sculptedHands}=await import('../tools/hands_fixture.mjs');
  const {station}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  await loadDogMeal();
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture),p=station('bowls',model.furniture,nav,nav.spawn());
  const {avatar,THREE:T}=await load(),root=avatar.root,h=await sculptedHands(T,root);
  const v=new T.Vector3(),n=h.mesh.geometry.attributes.position.count/2;
  // name, hand, from, to, half height, radius
  const held=[['chicken',1,2.3,17.7,2,1.3],['lid',1,20.6,32.5,.65,2.7],['scissors',0,3.9,17.7,1.2,1.5],['jar',0,22.5,30.9,3,2.5]];
  for(let f=0;f<=MEAL_SECONDS*30;f++){
    const t=f/30,life={...p,id:'bowls',choreography:true,t,weight:1};
    avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/30,life});h.update(life,1/30,f===0);
    if(f%6)continue;
    root.updateWorldMatrix(true,true);
    for(const [name,side,from,to,half,radius] of held){
      if(t<from||t>to)continue;
      const inverse=root.getObjectByName('life-meal-'+name).matrixWorld.clone().invert();
      let gap=Infinity,depth=0;
      for(let i=side*n;i<(side+1)*n;i+=3){
        h.mesh.getVertexPosition(i,v).applyMatrix4(h.mesh.matrixWorld).applyMatrix4(inverse);
        const sd=Math.max(Math.hypot(v.x,v.z)-radius,Math.abs(v.y)-half);
        gap=Math.min(gap,Math.max(0,sd));depth=Math.max(depth,-sd);
      }
      assert.ok(gap<=.5,`${name} has left the hand at ${t}: ${gap}`);
      assert.ok(depth<=(name==='jar'?1:1.6),`fingers ${depth.toFixed(2)} cm into the ${name} at ${t}`);
    }
  }
});

test('dog meal: a stopped meal leaves in the counter dishes only what went in',{skip},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
  const {coffeeCorner}=await import('./kitchen_coffee.js');
  const {setDishFill}=await import('./kitchen_static.js');
  const corner=coffeeCorner(T);
  const drawn=key=>corner.getObjectByName('parked-'+key).children[0].geometry;
  setDishFill('bowlA',true,false);setDishFill('bowlB',false,false);
  const all=drawn('bowlA').attributes.position.count,a=drawn('bowlA').drawRange.count,b=drawn('bowlB').drawRange.count;
  assert.ok(b<a&&a<all,`${b} < ${a} < ${all}`);
  // Nothing brown is left in the dish with chicken only, and no chicken in the empty one.
  const has=(key,hex)=>{const g=drawn(key),c=g.attributes.color,want=new T.Color(hex);
    for(let i=0;i<Math.min(c.count,g.drawRange.count);i++)if(Math.abs(c.getX(i)-want.r)+Math.abs(c.getY(i)-want.g)+Math.abs(c.getZ(i)-want.b)<1e-3)return true;
    return false;};
  assert.ok(has('bowlA','#e2c19a')&&!has('bowlA','#523624')&&!has('bowlB','#e2c19a')&&has('bowlB','#638b32'));
  setDishFill('bowlA',true,true);setDishFill('bowlB',true,true);
  assert.ok(has('bowlA','#523624')&&has('bowlB','#523624'));
});

test('dog meal: he can reach both dishes, and lifts them clear of the grinder',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {station}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  const {SPOT}=await import('./kitchen_coffee.js');
  await loadDogMeal();
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture),p=station('bowls',model.furniture,nav,nav.spawn());
  const {avatar,THREE:T}=await load(),root=avatar.root,v=new T.Vector3(),at=new T.Vector3();
  const rest=[];
  for(let f=0;f<=MEAL_SECONDS*30;f++){
    const t=f/30;
    avatar.update({x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/30,life:{...p,id:'bowls',choreography:true,t,weight:1}});
    if(t<35)continue;
    root.updateWorldMatrix(true,true);
    for(const i of [0,1]){
      const dish=root.getObjectByName('life-meal-dish-'+i);
      dish.getWorldPosition(at);
      rest[i]??=at.clone();
      // His hand comes to the dish; the dish does not jump to his hand.
      if(t<36.6)assert.ok(at.distanceTo(rest[i])<13,`dish ${i} jumps ${at.distanceTo(rest[i]).toFixed(1)} cm at ${t}`);
      for(let k=0;k<40;k++)for(const r of [.5,1]){
        const a=k*Math.PI/20;
        dish.localToWorld(v.set(4.6*r*Math.cos(a),2,11.5*r*Math.sin(a)));
        const dx=v.x-p.anchor.x,dz=v.z-p.anchor.y,c=Math.cos(p.anchor.angle||0),s=Math.sin(p.anchor.angle||0);
        const x=dx*c-dz*s-SPOT.grinder[0],z=dx*s+dz*c-SPOT.grinder[2];
        assert.ok(Math.abs(x)>4.3||Math.abs(z)>5.5,`dish ${i} in the grinder at ${t}`);
      }
    }
  }
});
