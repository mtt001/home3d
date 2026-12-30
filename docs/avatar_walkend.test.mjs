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
    if(last&&after>=-.1)now.forEach((v,k)=>{worst=Math.max(worst,v.distanceTo(last[k]));});
    last=now;
  }
  return worst;
}
for(const kind of ['drop','activity'])for(const fps of [30,60])test(kind+' handover at '+fps+' fps',{skip},async()=>{
  const jump=await handsAtEnd(kind,fps);
  console.log(kind,fps,'hand cm',jump.toFixed(2));
  assert.ok(jump*fps<120,kind+' '+fps+': '+jump.toFixed(2)+' cm');
});

function soles(avatar,feet,T){
  const mesh=avatar.root.getObjectByName('outfit-baked');
  return feet.map((foot,i)=>{
    const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]);
    const inv=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
    return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
      .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j).applyMatrix4(mesh.bindMatrix).applyMatrix4(inv));
  });
}
for(const fps of [30,60])test('outdoor braking keeps the support shoe in place at '+fps+' fps',{skip},async()=>{
  const {avatar,feet,THREE:T}=await load(),points=soles(avatar,feet,T),dt=1/fps;
  avatar.hide();
  const locks=[null,null];let slide=0,contacts=0;
  for(let i=0;i<Math.ceil((halt+1)*fps);i++){
    const t=i*dt,d=pace.distAt(t);
    avatar.update({x:0,z:-d,yaw:0,walking:t<halt,walkDistance:d,visible:true,dt,time:t,stairAt:Object.assign(()=>0,{y:0,solve:true,most:0}),holdLeash:[1,1]});
    avatar.root.updateMatrixWorld(true);
    feet.forEach((foot,k)=>{
      const m=foot.matrixWorld,e=m.elements;
      let low=Infinity,index=0;
      points[k].forEach((p,j)=>{const h=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13];if(h<low){low=h;index=j;}});
      if(Math.abs(low)>1.5){locks[k]=null;return;}
      const old=locks[k];
      if(old){
        const pos=points[k][old.index].clone().applyMatrix4(m);
        if(Math.abs(pos.y)<=1.5){
          if(t>halt-1.4){slide=Math.max(slide,Math.hypot(pos.x-old.pos.x,pos.z-old.pos.z));contacts++;}
          return;
        }
      }
      locks[k]={index,pos:points[k][index].clone().applyMatrix4(m)};
    });
  }
  console.log('brake',fps,'slide cm',slide.toFixed(2),'contacts',contacts);
  assert.ok(contacts>0&&slide<8,'support slides '+slide.toFixed(2)+' cm');
});

for(const fps of [30,60])test('a lead sliding around the hips moves smoothly at '+fps+' fps',{skip},async()=>{
  const {THREE:T}=await load();
  const {createWorldLeashes}=await import('./avatar_leashes.js');
  const V=(x,y,z)=>new T.Vector3(x,y,z),scene=new T.Scene(),ropes=createWorldLeashes({THREE:T,scene});
  const cap=(a,b,r)=>({a,b,r}),limbs=[cap(V(0,90,0),V(0,130,0),13),cap(V(0,130,0),V(0,150,0),14),
    ...[-9,9].flatMap(x=>[cap(V(x,85,0),V(x,45,0),8),cap(V(x,45,0),V(x,8,0),5.5)])];
  const hands=[V(20,80,20),V(60,80,20)],tips=[V(-85,30,-50),V(150,30,60)];
  let last=null,worst=0,hipFrames=0;
  for(let i=0;i<=3*fps;i++){
    tips[0].x=-85+70*i/(3*fps);
    ropes.update({hands,tips,body:{x:0,z:0},limbs,dt:1/fps,yaw:0,clipping:true});
    const pos=ropes.meshes[0].geometry.attributes.position;
    const centers=[];
    for(let j=0;j<pos.count;j+=6){
      const p=V(0,0,0),v=V(0,0,0);
      for(let k=0;k<6;k++)p.add(v.fromBufferAttribute(pos,j+k));
      centers.push(p.multiplyScalar(1/6));
    }
    if(centers.some(p=>p.y>=90&&p.y<=130&&Math.hypot(p.x,p.z)<20))hipFrames++;
    if(last)centers.forEach((p,j)=>{worst=Math.max(worst,p.distanceTo(last[j]));});
    last=centers;
  }
  console.log('rope',fps,'ring cm',worst.toFixed(2),'hip seconds',(hipFrames/fps).toFixed(3));
  ropes.dispose();
  assert.ok(worst*fps<300,'rope moves '+(worst*fps).toFixed(1)+' cm/s');
});
