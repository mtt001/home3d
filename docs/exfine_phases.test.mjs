import test from 'node:test';
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import * as E from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const names=['palml','palmr','lowerarml','lowerarmr','lowerlegl','lowerlegr','head'];
const sets={fitness:E.FITNESS,warmup:E.WARMUP,jog:[{id:'jog',repTime:2/3,reps:3}],
 cool:[{id:'easeMarch',repTime:2/3,reps:450}],stretch:E.STRETCH,mobility:E.MOBILITY,
 baduanjin:E.BADUANJIN,dynamic:E.DYNAMIC,taichi:E.TAICHI,yoga:E.YOGA,
 ...Object.fromEntries(Object.entries(E.AREAS).map(([k,v])=>['area-'+k,v.moves]))};

async function measure(set,index,fps,fraction){
 const {avatar,THREE:T,bone}=await load(),moves=sets[set],move=moves[index],next=moves[(index+1)%moves.length];
 const cycle=move.repTime?Math.min(2*move.repTime,E.moveLength(move)):move.seconds;
 const bones=names.map(bone),p=names.map(()=>new T.Vector3()),old=p.map(v=>v.clone());
 const show=s=>{
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/fps,exercise:s?.active?s:null});
  avatar.root.updateMatrixWorld(true);
  bones.forEach((b,i)=>b.getWorldPosition(p[i]));
 };
 const ex=E.createExercise({routine:set==='cool'?moves:E.FITNESS,coached:true});
 ex.start();
 const program=set.startsWith('area-')?(set==='area-stretch'?'stretch-area-set':set.slice(5)+'-set'):set+'-set';
 if(!['fitness','cool'].includes(set))assert.ok(ex.goTo(program));
 if(index)assert.ok(ex.goTo(move.id));
 avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
 for(let i=0;i<fps;i++)show(null);
 let phase='start',commanded=false;
 const peaks={};
 for(let frame=1;frame<Math.ceil((cycle+30)*fps);frame++){
  old.forEach((v,i)=>v.copy(p[i]));
  const s=ex.update(1/fps);
  if(!commanded&&s.move===move.id&&s.seconds>0)phase='cycle';
  show(s);
  const row=peaks[phase]??=Object.fromEntries(names.map(n=>[n,{speed:0,time:0}]));
  for(let i=0;i<names.length;i++){
   const speed=fps*p[i].distanceTo(old[i]);
   if(speed>row[names[i]].speed)row[names[i]]={speed,time:frame/fps,moveTime:s.seconds};
  }
  if(commanded){
   if(fraction===null?!s.preparing&&s.move===next.id&&s.seconds>.1:!s.active)return peaks;
  }else if(phase==='cycle'&&s.move===move.id&&s.seconds>=(fraction===null?cycle-1.5/fps:cycle*fraction-1e-8)){
   if(fraction===null){assert.ok(ex.goTo(next.id));phase='change';}
   else{ex.stop();phase='stop';}
   commanded=true;
  }
 }
 throw Error('Timed out '+set+' '+move.id);
}

test('reach stop wrist stays below 170 cm/s',{skip},async()=>{
 for(const fraction of [.25,.5,.75]){
  const peaks=await measure('stretch',0,60,fraction);
  assert.ok(Math.max(peaks.stop.palml.speed,peaks.stop.palmr.speed)<=170,'reach stop exceeds 170 cm/s');
 }
});

test('measure start cycle change and stops',{skip:skip||!process.env.EXFINE_PHASES_OUT},async()=>{
 for(const fps of [30,60])for(const [set,moves] of Object.entries(sets))for(let index=0;index<moves.length;index++){
  const rows=[];
  for(const fraction of [null,.25,.5,.75])rows.push({fraction,peaks:await measure(set,index,fps,fraction)});
  appendFileSync(process.env.EXFINE_PHASES_OUT,JSON.stringify({set,move:moves[index].id,
   next:moves[(index+1)%moves.length].id,fps,rows})+'\n');
 }
});
