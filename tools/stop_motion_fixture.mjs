import {readFileSync} from 'node:fs';
import {load} from './motion_fixture.mjs';
import {sculptedHands} from './hands_fixture.mjs';
import {houseStation} from '../docs/life_house.js';
import {createNav} from '../docs/fpv_nav.js';
import {station,fadeOut} from '../docs/owner_life.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
export async function setup(id){
 const {THREE:T,avatar,bone}=await load(), hands=await sculptedHands(T,avatar.root);
 const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
 if(id==='juice')applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture);
 const s=id==='wipe'?houseStation(id,model.furniture,nav,{x:700,y:300}):station(id,model.furniture,nav,nav.spawn());
 const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),q=()=>new T.Quaternion();
 const pos=n=>bone(n).getWorldPosition(v());
 const palm=side=>pos('palm'+side).add(v(0,5,-2.2).applyQuaternion(bone('palm'+side).getWorldQuaternion(q())));
 const wrist=side=>{
  const d=pos('palm'+side).sub(pos('lowerarm'+side)).normalize().applyQuaternion(bone('palm'+side).getWorldQuaternion(q()).invert());
  return [Math.atan2(d.z,d.y)*180/Math.PI,Math.atan2(d.x,d.y)*180/Math.PI];
 };
 avatar.update({visible:true,dt:1/60,x:s.end.x,z:s.end.y,yaw:s.yaw,life:{...s,id,choreography:true,t:0,weight:1}});
 await new Promise(r=>setTimeout(r,20));
 function step(life,stop=s.stops?.[0]){
  const p=id==='wipe'?stop:s;
  const opts={visible:true,dt:1/60,x:p.end.x,z:p.end.y,yaw:p.yaw,life};
  avatar.update(opts);hands.update(life,1/60,false,avatar.root.userData.juiceThumb);
  if(id==='juice')avatar.root.userData.juicePost?.(life);
  avatar.root.parent.updateMatrixWorld(true);
  return [palm('r'),palm('l')];
 }
 const mesh=avatar.root.getObjectByName('owner-hands');
 const table=model.furniture.find(i=>i.id==='客廳-4');
 const left=[];
 if(mesh){
  const si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight;
  for(let j=0;j<si.count;j++){
   let k=0;for(let n=1;n<4;n++)if(sw.getComponent(j,n)>sw.getComponent(j,k))k=n;
   left[j]=/(?:-l-|palml|middlehandl)/.test(mesh.skeleton.bones[si.getComponent(j,k)].name.toLowerCase());
  }
 }
 const vertex=v(),local=v(),inv=new T.Matrix4();
 function wipeClearance(palms){
  const cloth=avatar.root.getObjectByName('wipe-cloth');
  const visible=cloth?.visible&&cloth.parent.visible;
  const nearCloth=visible&&palms[0].distanceTo(palms[1])<45;
  const nearTable=palms.some(p=>Math.abs(p.y-table.h)<35);
  if(!nearTable&&!nearCloth)return [0,0];
  if(nearCloth)inv.copy(cloth.matrixWorld).invert();
  let depth=0,hit=0,deepSide='';const c=Math.cos(table.angle),sn=Math.sin(table.angle);
  for(let j=0;j<left.length;j++){
   mesh.getVertexPosition(j,vertex).applyMatrix4(mesh.matrixWorld);
   if(nearTable){
    const x=vertex.x-table.x,z=vertex.z-table.y;
    if(Math.abs(c*x+sn*z)<61&&Math.abs(-sn*x+c*z)<42&&table.h-vertex.y>depth){depth=table.h-vertex.y;deepSide=left[j]?'L':'R';}
   }
   if(nearCloth&&left[j]){
    local.copy(vertex).applyMatrix4(inv);
    if(Math.abs(local.x)<=6&&Math.abs(local.z)<=8&&local.y>=-.45&&local.y<=.725)hit++;
   }
  }
  return [depth,hit,deepSide];
 }
 return {T,avatar,bone,hands,s,v,q,pos,palm,wrist,step,fadeOut,wipeClearance};
}
// The same stow then fade phases used by createLife.cancel/tick.
export function* stopFrames(base,duration,fadeOut){
 for(let f=1;f<=Math.ceil((duration+1/fadeOut(base)+.05)*60);f++){
  const time=f/60,stow=Math.min(duration,time);
  const x=Math.max(0,Math.min(1,1-Math.max(0,time-duration)*fadeOut(base)));
  yield {...base,stow,weight:x*x*(3-2*x)};
 }
}
