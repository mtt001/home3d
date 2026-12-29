import {fileURLToPath} from 'node:url';
import {load} from '../motion_fixture.mjs';
import {FITNESS,WARMUP,STRETCH,MOBILITY,BADUANJIN,DYNAMIC,TAICHI,YOGA,makePose,movePose,moveLength} from '../../docs/avatar_exercise.js';
import {writeFileSync} from 'node:fs';
import {trouserSurface} from './surface.mjs';

const cool=[{id:'easeMarch',name:'緩和踏步',en:'Cool down',reps:450,repTime:2/3}];
export const moves=[...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC,...TAICHI,...YOGA,...cool];
const unique=[...new Map(moves.map(m=>[m.id,m])).values()];
const deg=180/Math.PI;
export async function measure(ids=unique.map(m=>m.id),meshContact=false){
 const {avatar,bone,THREE:T}=await load();
 const V=()=>new T.Vector3(),Q=()=>new T.Quaternion(), pos=(b,v)=>v.setFromMatrixPosition(b.matrixWorld);
 const torso=bone('torso'),hips=bone('hips'),v=V(),a=V(),e=V(),w=V(),axis=V(),f=V(),local=V(),sideAxis=V(),up=V(),hip=V(),knee=V(),prev=V(),surface=V(),q=Q(),inv=Q();
 const arms=['l','r'].map(s=>({s,upper:bone('upperarm'+s),lower:bone('lowerarm'+s),palm:bone('palm'+s),hip:bone('upperleg'+s),knee:bone('lowerleg'+s),twist:bone('forearm-twist-'+s+'-3'),last:V(),anchor:V(),contact:false,speeds:[],record:{}}));
 const result={};
 const cloth=meshContact?trouserSurface(avatar,T):null;
 for(const id of ids){
  const m=unique.find(x=>x.id===id);if(!m)throw Error(id);
  const p=makePose(), frames=Math.ceil(moveLength(m)*30);
  avatar.hide();
  movePose(p,m,0);
  for(let n=0;n<90;n++)avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose:p}});
  const out=result[id]={l:{},r:{}};
  for(const arm of arms){arm.contact=false;arm.speeds=[];arm.record=out[arm.s];}
  for(let frame=0;frame<=frames;frame++){
   const t=Math.min(moveLength(m),frame/30);
   movePose(p,m,t);
   avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose:p}});
   avatar.root.updateMatrixWorld(true);
   if(cloth && p.hands.some(h=>h.thigh>=.999))cloth.update();
   sideAxis.set(1,0,0).applyQuaternion(torso.getWorldQuaternion(q));
   for(let i=0;i<2;i++){
    const arm=arms[i],r=arm.record,h=p.hands[i];
    const note=(key,n)=>{if(!Number.isFinite(n))throw Error(id+' '+key);if(!r[key]||n>r[key][0])r[key]=[n,t];};
    pos(arm.upper,a);pos(arm.lower,e);pos(arm.palm,w);
    axis.copy(e).sub(a).normalize(); f.copy(w).sub(e).normalize();
    note('flare',Math.asin(Math.min(1,Math.max(0,axis.dot(sideAxis)*(i?-1:1))))*deg);
    arm.palm.getWorldQuaternion(q);inv.copy(q).invert();
    local.copy(f).applyQuaternion(inv);
    note('extension',Math.max(0,-Math.atan2(local.z,local.y)*deg));
    if(h.floor<.999 || h.u>2.801)note('extensionNonfloor',Math.max(0,-Math.atan2(local.z,local.y)*deg));
    note('side',Math.asin(Math.min(1,Math.abs(local.x)))*deg);
    note('twist',arm.twist?2*Math.acos(Math.min(1,Math.abs(arm.twist.quaternion.w)))*deg:0);
    note('elbow',Math.acos(Math.min(1,Math.max(-1,axis.dot(f))))*deg);
    up.set(0,0,1).applyQuaternion(arm.upper.getWorldQuaternion(q));
    note('backward',Math.max(0,-Math.asin(Math.min(1,Math.max(-1,prev.crossVectors(axis,f).dot(up)*(i?1:-1))))*deg));
    const floor=h.floor>=.999&&h.u<=2.801,thigh=h.thigh>=.999;
    const contact=floor||thigh;
    if(floor){
      local.set(0,.2,-.075);arm.palm.localToWorld(local);
      note('height',Math.abs(local.y));
      surface.copy(local);surface.y=0;
    }else if(thigh){
      pos(arm.hip,hip);pos(arm.knee,knee);
      axis.copy(knee).sub(hip).normalize();
      if(id==='adductor'){
        up.set(i?-.22:.22,0,-1).applyQuaternion(arm.hip.getWorldQuaternion(q));
        up.addScaledVector(axis,-up.dot(axis)).normalize();
        surface.copy(hip).lerp(knee,.15).addScaledVector(up,7.1);
      }else{
        surface.copy(hip).lerp(knee,.64);surface.y+=5.8+(h.thighLift||0);
      }
      if(cloth){
       local.set(0,.2,-.075);arm.palm.localToWorld(local);
       note('height',Math.abs(cloth.closest(local,surface)));
      }else note('height',w.distanceTo(surface));
      surface.copy(cloth?surface:w).sub(hip).applyQuaternion(inv.copy(arm.hip.getWorldQuaternion(q)).invert());
    }
    if(contact){
      if(!arm.contact)arm.anchor.copy(surface);
      note('slide',surface.distanceTo(arm.anchor));
      r.contacts=(r.contacts||0)+1;
    }
    arm.contact=contact;
    if(frame){const speed=w.distanceTo(arm.last)*30;arm.speeds.push(speed);}
    arm.last.copy(w);
   }
  }
  for(const arm of arms){
   const r=arm.record,sp=arm.speeds;
   for(let i=1;i<sp.length-1;i++){
    const n=sp[i]/Math.max(1,(sp[i-1]+sp[i+1])/2);
    if(!r.jump||n>r.jump[0])r.jump=[n,(i+1)/30];
   }
  }
 }
 return result;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const ids=process.argv.slice(2);const r=await measure(ids.length?ids:undefined,!!process.env.PALM_MESH);
 writeFileSync('tools/palms/measurements.json',JSON.stringify(r,null,2));
}
