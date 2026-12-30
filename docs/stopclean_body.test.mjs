import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createLife,station,storyAt} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const items=applyKitchenPhoto(model.furniture),nav=createNav(model,()=>items);
test('walking releases stay in the body frame in five directions',{skip},async()=>{
 const {avatar,THREE:T,bone}=await load(),root=avatar.root;
 globalThis.window={addEventListener(){}};
 globalThis.document={createElement:()=>({style:{}})};
 const joints=['palmr','palml','lowerarmr','lowerarml'].map(bone);
 let worst=0,where='';const rows={};
 for(const fps of [30,60])for(const id of ['wash','juice','vacuum','tv','stretch','fridge'])
 for(const [dx,dz,len] of [[0,-1,150],[-1,0,150],[1,0,150],[0,1,150],[0,-1,60]]){
  const a=station(id,items,nav,nav.spawn());if(!a)continue;
  const life=createLife({select:storyAt,host:{append(){},dataset:{}},stop(){},begin:k=>({...station(k,items,nav,a.end),path:[]})});
  life.ask(id);life.tick(1,true,false);life.tick(5,true,false);
  const opts={x:a.end.x,z:a.end.y,yaw:a.yaw,visible:true,dt:1/fps};
  for(let f=0;f<fps;f++){life.tick(1/fps,true,false);avatar.update({...opts,life:life.pose});}
  life.cancel();
  let peak=0;
  const prev=joints.map(j=>root.worldToLocal(j.getWorldPosition(new T.Vector3())));
  for(let f=0;f<Math.ceil(1.2*fps);f++){
   const dist=Math.min(len,(f+1)*150/fps);
   life.tick(1/fps,true,dist<len);
   avatar.update({...opts,x:opts.x+dx*dist,z:opts.z+dz*dist,walking:dist<len,walkDistance:dist,life:life.pose});
   for(let i=0;i<joints.length;i++){
    const p=root.worldToLocal(joints[i].getWorldPosition(new T.Vector3()));
    const step=p.distanceTo(prev[i]);prev[i].copy(p);peak=Math.max(peak,step);
    if(step>worst){worst=step;where=[id,fps,dx,dz,f,i].join(',');}
   }
  }
  rows[[id,fps,dx,dz,len].join(':')]=peak;
 }
 if(process.env.STOPCLEAN_OUTPUT)writeFileSync(process.env.STOPCLEAN_OUTPUT,JSON.stringify(rows));
 console.log('body step',worst,where);
 if(!process.env.STOPCLEAN_OUTPUT){
  const wash=Math.max(...Object.entries(rows).filter(([k])=>k.startsWith('wash:')).map(([,v])=>v));
  assert.ok(wash<8,'wash body step '+wash);
  assert.ok(worst<15,'body step '+worst+' '+where);
  // Putting the vacuum down at 60 fps: the live version moved an elbow 13.7 cm in one frame.
  const vacuum=Math.max(...Object.entries(rows).filter(([k])=>k.startsWith('vacuum:60:')).map(([,v])=>v));
  assert.ok(vacuum<9,'vacuum body step '+vacuum);
 }
});
