import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from '../docs/dog_rig.js';
import {makeDogBrain} from '../docs/dog_brain.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set HOME3D_THREE_MODULE';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const dogs=model.furniture.filter(d=>d.category==='dog'),dt=1/60;
const hips=['front-near','front-far','rear-near','rear-far'];

test('floor posture steps keep loaded paws fixed and hips attached', {skip},async()=>{
 const T=await import(pathToFileURL(path).href);
 for(const dog of dogs)for(const action of ['sit','lie','get up']){
  const {root,update}=makeDogRig(T,dog),parts=hips.map(n=>root.getObjectByName(n+'-hip'));
  const last=parts.map(()=>new T.Vector3()),was=[false,false,false,false],p=new T.Vector3();
  let travel=[0,0,0,0],highest=[0,0,0,0];
  for(let frame=0;frame<300;frame++){
   const state=action==='get up'?(frame<30?'stand':frame<120?'down':'stand'):
     frame<30?'stand':action==='sit'?'sit':'down';
   update(dt,{state,speed:0,x:0,y:0,heading:0});root.updateMatrixWorld(true);
   let swings=0;
   parts.forEach((hip,i)=>{
    p.set(dog.w*(i<2?.045:-.023),-dog.h*.401,0).applyMatrix4(hip.matrixWorld);
    const swing=root.userData.postureSwing[i],height=root.userData.lowest(hip);
    if(swing){swings++;highest[i]=Math.max(highest[i],height);}
    if(frame&&!swing&&!was[i])travel[i]+=Math.hypot(p.x-last[i].x,p.z-last[i].z);
    assert.ok(root.userData.postureHipShift[i]<2, 'hip displacement');
    last[i].copy(p);was[i]=swing;
   });
   assert.ok(swings<=2,'at most one diagonal swings');
  }
  for(let i=0;i<4;i++){
   assert.ok(travel[i]<2,`${dog.name} ${action} ${hips[i]} loaded travel ${travel[i]}`);
   assert.ok(highest[i]>=2&&highest[i]<=4.1,`${dog.name} ${action} ${hips[i]} lift ${highest[i]}`);
  }
 }
});

test('route preparation and stop settle stay within their timing windows',{skip},async()=>{
 const T=await import(pathToFileURL(path).href);
 const brain=makeDogBrain(model,structuredClone(model.furniture)),dog=dogs[0];
 assert.ok(brain.playMove(dog.id,{x:764,y:300},120));
 let first=-1,prep=0;
 for(let i=0;i<60;i++){
  const p=brain.update(dt).find(q=>q.id===dog.id);
  if(p.prep>0)prep++;
  if(p.speed>0&&first<0)first=(i+1)*dt;
 }
 assert.ok(prep*dt>=.12&&prep*dt<=.2);
 assert.ok(first>0&&first<=.2,`first step at ${first}`);
 const {root,update}=makeDogRig(T,dog),body=root.getObjectByName('body');
 for(let i=0;i<60;i++)update(dt,{state:'walk',speed:60,x:i,y:0,heading:0});
 let peak=0,late=0;
 for(let i=0;i<30;i++){
  update(dt,{state:'stand',speed:0,x:59,y:0,heading:0});
  if(i<18)peak=Math.max(peak,body.position.x);
  else late=Math.max(late,Math.abs(body.position.x));
 }
 assert.ok(peak>1,'forward settle');
 assert.ok(late<.3,'settled by 0.3 seconds');
});
