import test from 'node:test';
import assert from 'node:assert/strict';
import {FITNESS,STRETCH,MOBILITY,makePose,movePose} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const move=id=>[...FITNESS,...STRETCH].find(m=>m.id===id);
const at=(id,t)=>movePose(makePose(),move(id),t);

// Elbow and knee bend in degrees; 0 is a straight limb.
async function skeleton(){
 const {avatar,bone,THREE}=await load();
 const v=n=>bone(n).getWorldPosition(new THREE.Vector3());
 const bend=(a,b,c)=>180-v(a).sub(v(b)).angleTo(v(c).sub(v(b)))*180/Math.PI;
 const show=pose=>{
  for(let n=0;n<30;n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:.05,exercise:{pose}});
  avatar.root.updateMatrixWorld(true);
 };
 return {v,bend,show};
}

test('high knees keep both elbows folded and the hands never punch out straight', {skip}, async()=>{
 const {bend,show}=await skeleton();
 for(const t of [1.6*2+.4,1.6*2+.8,1.6*3+.8,1.6*3+1.2,1.6*7]){
  show(at('march',t));
  for(const s of ['l','r']){
   const elbow=bend('upperarm'+s,'lowerarm'+s,'palm'+s);
   assert.ok(elbow>65&&elbow<125,`t=${t} ${s} elbow ${elbow}`);
  }
 }
});

test('high-knee arms start and end hanging, and move without a jump between reps', ()=>{
 const end=16*1.6;
 for(const t of [0,end])for(const h of at('march',t).hands)assert.ok(h.u<84&&h.f<11);
 let last=at('march',0);
 for(let t=1/60;t<end;t+=1/60){
  const p=at('march',t);
  for(let i=0;i<2;i++)for(const k of ['s','f','u'])
   assert.ok(Math.abs(p.hands[i][k]-last.hands[i][k])<2.5,`${k} at ${t}`);
  last=p;
 }
});

test('the squat counter-balance reaches forward with nearly straight arms', {skip}, async()=>{
 const {v,bend,show}=await skeleton();
 show(at('squat',2.6*2+1.35));
 for(const s of ['l','r']){
  assert.ok(bend('upperarm'+s,'lowerarm'+s,'palm'+s)<50,'elbow');
  assert.ok(v('upperarm'+s).z-v('palm'+s).z>42,'hands well ahead of the shoulders');
 }
});

test('the calf stretch holds the back leg straight and the front knee bent', {skip}, async()=>{
 const {v,bend,show}=await skeleton();
 for(const [t,back,front] of [[7,'l','r'],[21,'r','l']]){
  show(at('calf',t));
  assert.ok(bend('upperleg'+back,'lowerleg'+back,'foot'+back)<10,'back knee');
  assert.ok(bend('upperleg'+front,'lowerleg'+front,'foot'+front)>40,'front knee');
  assert.ok(v('foot'+back).y<6,'back heel down');
 }
});

// Seen from the front, neither forearm may cross the face: any part of it that
// is within the width and height of the face has to be behind the head centre.
test('triceps: the helping forearm passes behind the head, on both sides and through the change-over', {skip}, async t=>{
 const {avatar,bone}=await load();
 const triceps=MOBILITY.find(m=>m.id==='triceps');
 const P=n=>bone(n).getWorldPosition(bone(n).position.clone());
 let front=Infinity,worst='',held=0;
 for(let n=0;n<=32*30;n++){
  const time=Math.min(n/30,32-1e-3);
  avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose:movePose(makePose(),triceps,time)}});
  avatar.root.updateMatrixWorld(true);
  const head=P('head');
  for(const s of ['l','r']){
   const elbow=P('lowerarm'+s),wrist=P('palm'+s);
   for(let k=0;k<=1.3;k+=.05){ // past the wrist to the fingers
    const q=elbow.clone().lerp(wrist,k);
    if(Math.abs(q.x-head.x)>9||q.y<head.y+1||q.y>head.y+22)continue;
    held++;
    const behind=q.z-head.z; // +z is behind the avatar at yaw 0
    if(behind<front){front=behind;worst=`t=${time.toFixed(2)} ${s} k=${k.toFixed(2)}`;}
   }
  }
 }
 t.diagnostic(JSON.stringify({front,worst,held}));
 assert.ok(front>0,`forearm crosses the face: ${front.toFixed(1)} cm, ${worst}`);
});
