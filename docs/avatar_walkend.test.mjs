import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createPace} from './world/journey_pace.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const pace=createPace(1200,d=>[0,0,-d],[1200]);
const halt=pace.timeAt(1200);
async function handsAtEnd(kind,fps){
  const {avatar,bone,THREE:T}=await load(),dt=1/fps;
  const palms=['palml','palmr'].map(bone),p=new T.Vector3();
  avatar.hide();
  let last=null,worst=0;
  for(let i=0;i<Math.ceil((halt+2)*fps);i++){
    const t=i*dt,d=pace.distAt(t),walking=t<halt;
    const after=t-halt;
    const hold=kind==='drop'?(after<.08?[1,1]:[1,0]):after<.08?[1,1]:[0,0];
    const life=kind==='activity'&&after>=.08?{id:'coffee',t:after-.08,weight:1}:undefined;
    avatar.update({x:0,z:-d,yaw:0,walking,walkDistance:d,visible:true,dt,time:t,holdLeash:hold,life});
    avatar.root.updateMatrixWorld(true);
    const now=palms.map(b=>avatar.root.worldToLocal(b.localToWorld(p.set(0,.18,0))).clone());
    if(last&&after>=-.1)now.forEach((v,k)=>{if(v.distanceTo(last[k])>worst){worst=v.distanceTo(last[k]);if(process.env.WALKEND_DEBUG)console.log(kind,fps,t-halt,k,worst);}});
    last=now;
  }
  return worst;
}
for(const kind of ['drop','activity'])for(const fps of [30,60])test(kind+' handover at '+fps+' fps',{skip},async()=>{
  const jump=await handsAtEnd(kind,fps);
  console.log(kind,fps,'hand cm',jump.toFixed(2));
  assert.ok(jump*fps<120,kind+' '+fps+': '+jump.toFixed(2)+' cm');
});
