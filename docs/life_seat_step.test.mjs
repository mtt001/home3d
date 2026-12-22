// Sitting down, getting up and leaving the stove, driven as fpv.js drives the real rig.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)&&'Set HOME3D_THREE_MODULE';
const DT=1/30,PLANTED=5.2;   // ankle height (cm) under which a shoe is on the floor

async function home(){
  globalThis.document??={createElement:()=>({style:{},hidden:false}),body:null};
  globalThis.window??={addEventListener(){}};
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T}=await load();
  const {station,createLife,storyAt}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  const {travelSpeed}=await import('./life_transition.js');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=applyKitchenPhoto(structuredClone(model.furniture));
  const nav=createNav(model,()=>items);
  let point=nav.spawn(),yaw=0,route=[],speed=0,travelled=0;
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,stop(){route=[];},clock:()=>Date.UTC(2026,11,22,1),
    begin:id=>{const got=station(id,items,nav,point);if(got)route=got.path;return got;}});
  const bones={};avatar.root.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  const at=name=>bones[name].getWorldPosition(new T.Vector3());
  function frame(){
    let walking=false,routeYaw=null;
    life.tick(DT,true,route.length>0);
    if(life.facing!=null)yaw+=Math.atan2(Math.sin(life.facing-yaw),Math.cos(life.facing-yaw))*(1-Math.exp(-DT*6));
    if(!life.holding&&!life.walkingOff&&route.length){
      speed=travelSpeed(speed,point,route,DT);let rest=speed*DT;const from=point;
      while(rest>0&&route.length){const q=route[0],d=Math.hypot(q.x-point.x,q.y-point.y);
        if(d<=rest){point=q;rest-=d;route.shift();}else{point={x:point.x+(q.x-point.x)*rest/d,y:point.y+(q.y-point.y)*rest/d};rest=0;}}
      const dx=point.x-from.x,dy=point.y-from.y;
      if(Math.hypot(dx,dy)>.05){walking=true;yaw=routeYaw=Math.atan2(dx,-dy);travelled+=Math.hypot(dx,dy);}
    }else speed=0;
    const resting=life.sitting?.seat,stance=life.stance,seated=!!resting;
    if(stance?.yaw!=null){walking=true;routeYaw=stance.yaw;travelled+=stance.step;}
    const actor=resting||(stance?{x:point.x+stance.dx,y:point.y+stance.dy}:point);
    avatar.update({footing:stance?.feet&&{...stance.feet,z:stance.feet.y},life:life.pose,walkDistance:travelled,x:actor.x,z:actor.y,
      yaw:routeYaw??yaw,walking,seated,seatOffset:resting?.seatOffset??0,seatArms:resting?.arms,visible:true,dt:DT});
    avatar.root.updateMatrixWorld(true);
    return {seated,walking,feet:[at('footl'),at('footr')],hips:at('upperlegl').add(at('upperlegr')).multiplyScalar(.5),
      hand:at('palmr').sub(avatar.root.position)};
  }
  function go(id){
    life.reset();route=[];point=nav.spawn();yaw=0;avatar.hide();
    avatar.update({x:point.x,z:point.y,yaw:0,visible:true,dt:.1});
    assert.ok(life.ask(id),id);
    for(let n=0;route.length;n++){assert.ok(n<3000);frame();}
  }
  return {life,frame,go,point:()=>point,free:p=>nav.free(p.x,p.y),place(p){point={x:p.x,y:p.y};yaw=p.yaw;}};
}

const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// How far a shoe travels while it stays on the floor.
function slide(frames){
  const sum=[0,0];
  for(let i=1;i<frames.length;i++)for(let k=0;k<2;k++){
    const a=frames[i-1].feet[k],b=frames[i].feet[k];
    if(a.y<=PLANTED&&b.y<=PLANTED)sum[k]+=flat(a,b);
  }
  return Math.max(...sum);
}

// Getting up, to the first stride; walking has its own foot-plant tests.
const beforeWalking=up=>{const off=up.findIndex(f=>f.walking);return off<0?up:up.slice(0,off);};

test('sitting down and getting up: real steps, planted shoes, a short way down', {skip}, async()=>{
  const {life,frame,go}=await home();
  for(const id of ['tv','eat','desk']){
    go(id);
    const down=[];
    while(!down.some(f=>f.seated))down.push(frame());
    for(let i=0;i<60;i++)down.push(frame());
    const apart=flat(...down.at(-1).feet);
    assert.ok(apart>15&&apart<30,`${id}: shoes ${apart.toFixed(0)} cm apart once seated`);
    assert.ok(slide(down)<3,`${id}: a planted shoe slid ${slide(down).toFixed(1)} cm sitting down`);
    let last=0;
    down.forEach((f,i)=>{if(f.feet.some(p=>p.y>PLANTED+2))last=i;});
    const travel=flat(down[last].hips,down.at(-1).hips);
    assert.ok(travel<36,`${id}: hips glide ${travel.toFixed(0)} cm after the last step`);
    life.cancel();
    const up=[];
    for(let i=0;i<100;i++)up.push(frame());
    const rise=beforeWalking(up);
    assert.ok(rise.length>20&&rise.every(f=>!f.seated||f.feet.every(p=>p.y<=PLANTED)));
    assert.ok(slide(rise)<3,`${id}: a planted shoe slid ${slide(rise).toFixed(1)} cm getting up`);
    assert.equal(life.stance,null);
  }
});

test('opened already seated, the first get-up keeps the shoes planted', {skip}, async()=>{
  const {life,frame,place}=await home();
  life.reset();assert.ok(life.ask('tv'));place(life.settle());
  for(let i=0;i<60;i++)frame();
  life.cancel();
  const up=[];for(let i=0;i<100;i++)up.push(frame());
  assert.ok(slide(beforeWalking(up))<3,'slid '+slide(beforeWalking(up)).toFixed(1));
});

test('the walking point never leaves open floor, so a tap or the stick still works', {skip}, async()=>{
  const {life,frame,go,point,free}=await home();
  go('tv');
  for(let i=0;i<60;i++)frame();
  life.cancel();
  for(let i=0;i<100;i++){frame();assert.ok(free(point()));}
});

test('interrupted while stepping back, he steps out again instead of jumping', {skip}, async()=>{
  const {life,frame,go}=await home();
  go('tv');
  let before;
  for(let i=0;i<22;i++)before=frame();
  assert.ok(life.stance&&Math.hypot(life.stance.dx,life.stance.dy)>15,'mid-way back');
  life.cancel();
  for(let i=0;i<40;i++){
    const now=frame();
    assert.ok(flat(before.hips,now.hips)<8,'hips jumped '+flat(before.hips,now.hips).toFixed(1));
    before=now;
  }
  assert.equal(life.stance,null);
});

test('leaving the stove the right hand comes down and round without a snap', {skip}, async()=>{
  const {life,frame,go}=await home();
  for(const next of ['eat',null]){
    go('cook');
    while(!(life.pose?.t>8))frame();
    if(next)life.ask(next);else life.cancel();
    let before=frame().hand,peak=0;
    for(let i=0;i<36;i++){
      const f=frame(),speed=f.hand.distanceTo(before)/DT;
      before=f.hand;
      // Up to the first strides; after that the arms swing with the walk.
      if(i<32)peak=Math.max(peak,speed);
    }
    assert.ok(peak<125,`right hand ${peak.toFixed(0)} cm/s (${next??'stop'})`);
  }
});
