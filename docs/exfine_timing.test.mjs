import test from 'node:test';
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import * as E from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('reach releases within 2.6 seconds',()=>{
 const e=E.createExercise({routine:E.FITNESS,coached:true});
 e.start();e.goTo('stretch-set');e.goTo('reach');
 let s;for(let i=0;i<1200;i++){s=e.update(1/60);if(!s.preparing&&s.move==='reach'&&s.seconds>=6)break;}
 e.stop();let frames=0;do{s=e.update(1/60);frames++;}while(s.active&&frames<1200);
 assert.ok(frames/60<=2.6,'stop took '+frames/60);
});
test('reach return target travels below 170 cm/s',()=>{
 const ex=E.createExercise({routine:E.FITNESS,coached:true});
 ex.start();ex.goTo('stretch-set');ex.goTo('reach');
 let s;for(let i=0;i<1200;i++){
  s=ex.update(1/60);
  if(!s.preparing&&s.move==='reach'&&s.seconds>=6)break;
 }
 const previous=s.pose.hands.map(h=>[h.s,h.f,h.u]);
 ex.stop();let peak=0;
 do{
  s=ex.update(1/60);
  s.pose.hands.forEach((h,i)=>{
   const p=previous[i];
   peak=Math.max(peak,60*Math.hypot(h.s-p[0],h.f-p[1],h.u-p[2]));
   p[0]=h.s;p[1]=h.f;p[2]=h.u;
  });
 }while(s.active);
 assert.ok(peak<170,'reach target '+peak+' cm/s');
});
test('all stretch and knee-tap stops finish within 2.6 seconds',()=>{
 for(const [program,moves] of [['stretch-set',E.STRETCH],['mobility-set',E.MOBILITY],
   ['warmup-set',E.WARMUP.filter(m=>m.id==='kneeTouch')]]){
  for(const move of moves)for(const fraction of [.25,.5,.75]){
   const ex=E.createExercise({routine:E.FITNESS,coached:true});
   ex.start();ex.goTo(program);ex.goTo(move.id);
   const cycle=move.seconds??move.repTime*2;
   let s;for(let i=0;i<1800;i++){
    s=ex.update(1/60);
    if(!s.preparing&&s.move===move.id&&s.seconds>=cycle*fraction-1e-8)break;
   }
   assert.equal(s.move,move.id);
   ex.stop();let frames=0;
   do{s=ex.update(1/60);frames++;}while(s.active&&frames<180);
   assert.ok(frames/60<=2.6,move.id+' '+fraction+' took '+frames/60);
  }
 }
});
test('measure slow flow entry times',{skip:!process.env.EXFINE_ENTRIES_OUT},()=>{
 for(const from of E.TAICHI)for(const fraction of [.25,.5,.75])
  for(const to of ['tcCloud','tcClose','tcCrane','tcBrush']){
   const ex=E.createExercise({routine:E.FITNESS,coached:true});
   ex.start();ex.goTo('taichi-set');ex.goTo(from.id);
   let s;for(let i=0;i<2400;i++){
    s=ex.update(1/60);
    if(!s.preparing&&s.move===from.id&&s.seconds>=from.seconds*fraction-1e-8)break;
   }
   assert.ok(ex.goTo(to));
   let frames=0;do{s=ex.update(1/60);frames++;}while((s.preparing||s.seconds<=0)&&frames<600);
   appendFileSync(process.env.EXFINE_ENTRIES_OUT,JSON.stringify({from:from.id,fraction,to,seconds:frames/60-s.seconds})+'\n');
  }
});
test('measure command clocks without the rig',{skip:!process.env.EXFINE_CLOCKS_OUT},()=>{
 const sets={fitness:E.FITNESS,warmup:E.WARMUP,jog:[{id:'jog',repTime:2/3,reps:3}],
   cool:[{id:'easeMarch',repTime:2/3,reps:450}],stretch:E.STRETCH,mobility:E.MOBILITY,
   baduanjin:E.BADUANJIN,dynamic:E.DYNAMIC,taichi:E.TAICHI,yoga:E.YOGA,
   ...Object.fromEntries(Object.entries(E.AREAS).map(([k,v])=>['area-'+k,v.moves]))};
 for(const [set,moves] of Object.entries(sets))for(let index=0;index<moves.length;index++)
  for(const fraction of [.25,.5,.75])for(const change of [false,true]){
   const move=moves[index],cycle=move.repTime?Math.min(move.repTime*2,E.moveLength(move)):move.seconds;
   const ex=E.createExercise({routine:set==='cool'?moves:E.FITNESS,coached:true});ex.start();
   const program=set.startsWith('area-')?(set==='area-stretch'?'stretch-area-set':set.slice(5)+'-set'):set+'-set';
   if(!['fitness','cool'].includes(set))assert.ok(ex.goTo(program));
   if(index)assert.ok(ex.goTo(move.id));
   let s,commanded=false,frames=0,arrival=0;
   for(let i=0;i<((Number.isFinite(cycle)?cycle:0)+30)*60;i++){
    s=ex.update(1/60);
    if(commanded){
     frames++;
     if(change?!s.preparing&&s.move===moves[(index+1)%moves.length].id&&s.seconds>.1:!s.active){
      if(change)arrival=s.seconds;
      break;
     }
    }else if(!s.preparing&&s.move===move.id&&s.seconds>=cycle*fraction-1e-8){
     if(change)assert.ok(ex.goTo(moves[(index+1)%moves.length].id));else ex.stop();
     commanded=true;
    }
   }
   assert.ok(commanded);
   appendFileSync(process.env.EXFINE_CLOCKS_OUT,JSON.stringify({set,move:move.id,fraction,change,seconds:frames/60-arrival})+'\n');
  }
});
test('measure standing before a floor entry',{skip:!process.env.EXFINE_FLOOR_ENTRY_OUT},()=>{
 for(const fraction of [.25,.5,.75]){
  const ex=E.createExercise({routine:E.FITNESS,coached:true});
  ex.start();ex.goTo('upper-set');ex.goTo('triceps');
  let s;for(let i=0;i<1800;i++){
   s=ex.update(1/60);
   if(!s.preparing&&s.move==='triceps'&&s.seconds>=32*fraction-1e-8)break;
  }
  assert.ok(ex.goTo('pushup'));
  let frames=0;do{s=ex.update(1/60);frames++;}
  while(s.tip==='先抬起手，再放下'&&frames<180);
  appendFileSync(process.env.EXFINE_FLOOR_ENTRY_OUT,JSON.stringify({fraction,standSeconds:frames/60})+'\n');
 }
});
test('stop and change timings',{skip:skip||!process.env.EXFINE_TIMES_OUT},async()=>{
 const {avatar,THREE:T,bone}=await load();
 const fps=Number(process.env.EXFINE_FPS||60),dt=1/fps;
 const palms=['palml','palmr'].map(bone),p=palms.map(()=>new T.Vector3()),old=p.map(()=>new T.Vector3());
 const sets={fitness:E.FITNESS,warmup:E.WARMUP,jog:[{id:'jog',repTime:2/3,reps:3}],cool:[{id:'easeMarch',repTime:2/3,reps:450}],
 stretch:E.STRETCH,mobility:E.MOBILITY,baduanjin:E.BADUANJIN,dynamic:E.DYNAMIC,taichi:E.TAICHI,yoga:E.YOGA,
 ...Object.fromEntries(Object.entries(E.AREAS).map(([k,v])=>['area-'+k,v.moves]))};
 for(const [set,moves] of Object.entries(sets))for(let index=0;index<moves.length;index++){
  const move=moves[index],cycle=move.repTime?Math.min(move.repTime*2,E.moveLength(move)):move.seconds;
  for(const fraction of [.25,.5,.75])for(const change of [false,true]){
   const ex=E.createExercise({routine:set==='cool'?moves:E.FITNESS,coached:true});ex.start();
   const program=set.startsWith('area-')?(set==='area-stretch'?'stretch-area-set':set.slice(5)+'-set'):set+'-set';
   if(!['fitness','cool'].includes(set))ex.goTo(program);
   if(index)ex.goTo(move.id);
   const show=s=>{avatar.update({x:0,z:0,yaw:0,visible:true,dt,exercise:s?.active?s:null});avatar.root.updateMatrixWorld(true);palms.forEach((b,i)=>b.getWorldPosition(p[i]));};
   avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
   for(let i=0;i<fps;i++)show(null);
   let commanded=false,frames=0,peak=0,arrival=0;
   for(let i=0;i<(Number.isFinite(cycle)?cycle*fps:0)+30*fps;i++){
    const s=ex.update(dt);show(s);
    if(commanded){
     frames++;for(let j=0;j<2;j++)peak=Math.max(peak,fps*p[j].distanceTo(old[j]));
     if(change?!s.preparing&&s.move===moves[(index+1)%moves.length].id&&s.seconds>.1:!s.active){
       if(change)arrival=s.seconds;
       break;
     }
    }else if(!s.preparing&&s.move===move.id&&s.seconds>=cycle*fraction-1e-8){
     if(change)assert.ok(ex.goTo(moves[(index+1)%moves.length].id),'next move not selected');else ex.stop();
     commanded=true;
    }
    p.forEach((v,j)=>old[j].copy(v));
   }
   if(!commanded)throw Error(set+' '+move.id);
   appendFileSync(process.env.EXFINE_TIMES_OUT,JSON.stringify({set,move:move.id,fraction,change,seconds:frames/fps-arrival,wrist:peak})+'\n');
  }
 }
});
