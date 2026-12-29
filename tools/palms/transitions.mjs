// Sample the coached floor entry and return and a representative kneeling reach.
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {load} from '../motion_fixture.mjs';
import {createExercise} from '../../docs/avatar_exercise.js';

export async function measureTransitions(ids=['pushup','plank'],kneeling=true){
 const {avatar,bone,THREE:T}=await load();
 const V=()=>new T.Vector3(),Q=()=>new T.Quaternion(),a=V(),e=V(),w=V(),u=V(),f=V(),x=V(),v=V(),q=Q(),inv=Q(),normal=V(),cross=V(),face=V();
 const torso=bone('torso'),arms=['l','r'].map(s=>({s,upper:bone('upperarm'+s),lower:bone('lowerarm'+s),palm:bone('palm'+s),twist:bone('forearm-twist-'+s+'-3'),last:V(),anchor:V(),contact:false,speeds:[]}));
 const result={},tags=[],d=180/Math.PI,dt=1/30;
 const pos=(b,o)=>o.setFromMatrixPosition(b.matrixWorld);
 function sample(id,t,hands){
  tags.push(id);
  const out=result[id]??={l:{},r:{}};
  avatar.root.updateMatrixWorld(true);
  x.set(1,0,0).applyQuaternion(torso.getWorldQuaternion(q));
  for(let i=0;i<2;i++){
   const arm=arms[i],r=out[arm.s];
   const note=(k,n)=>{if(!r[k]||n>r[k][0])r[k]=[n,t];};
   pos(arm.upper,a);pos(arm.lower,e);pos(arm.palm,w);
   u.copy(e).sub(a).normalize();f.copy(w).sub(e).normalize();
   note('flare',Math.asin(Math.min(1,Math.max(0,u.dot(x)*(i?-1:1))))*d);
   inv.copy(arm.palm.getWorldQuaternion(q)).invert();v.copy(f).applyQuaternion(inv);
   note('extension',Math.max(0,-Math.atan2(v.z,v.y)*d));
   note('side',Math.asin(Math.min(1,Math.abs(v.x)))*d);
   note('twist',2*Math.acos(Math.min(1,Math.abs(arm.twist.quaternion.w)))*d);
   normal.set(0,0,1).applyQuaternion(arm.upper.getWorldQuaternion(q));
   note('backward',Math.max(0,-Math.asin(Math.min(1,Math.max(-1,cross.crossVectors(u,f).dot(normal)*(i?1:-1))))*d));
   face.set(0,.2,-.075);arm.palm.localToWorld(face);
   if(!hands || face.y>.8 || hands[i].floor===0)
    note('extensionNonfloor',Math.max(0,-Math.atan2(v.z,v.y)*d));
   const contact=hands?.[i]?.floor>=.999&&hands[i].u<=2.801;
   if(contact){
    note('height',Math.abs(face.y));
    if(!arm.contact)arm.anchor.copy(face);
    note('slide',Math.hypot(face.x-arm.anchor.x,face.z-arm.anchor.z));
   }
   arm.contact=!!contact;
   if(arm.seen)arm.speeds.push(w.distanceTo(arm.last)*30);
   arm.last.copy(w);arm.seen=true;
  }
 }
 function jumps(keys){
  for(const arm of arms)for(let n=1;n<arm.speeds.length-1;n++){
   const sp=arm.speeds,z=sp[n]/Math.max(1,(sp[n-1]+sp[n+1])/2);
   for(const key of [tags[n+1]]){
    const r=result[key]?.[arm.s];
    if(r&&(!r.jump||z>r.jump[0]))r.jump=[z,(n+1)/30];
   }
  }
 }
 function reset(){
  avatar.hide();tags.length=0;
  for(let n=0;n<90;n++)avatar.update({visible:true,x:0,z:0,yaw:0,dt});
  for(const arm of arms){arm.contact=arm.seen=false;arm.speeds=[];}
 }
 for(const id of ids){
  const ex=createExercise({coached:true});ex.start();ex.goTo(id);reset();
  let stopped=false;
  for(let n=0;n<400;n++){
   const s=ex.update(dt);
   if(!stopped&&!s.preparing&&s.seconds>=.3){ex.stop();stopped=true;}
   avatar.update({visible:true,x:0,z:0,yaw:0,dt,exercise:{pose:s.pose}});
   sample(id+(stopped?'-return':'-out'),n/30,s.pose.hands);
   if(stopped&&!s.active)break;
  }
  jumps([id+'-out',id+'-return']);
 }
 if(!kneeling)return result;
 const target=V().set(35,41,0),play={phase:'pet',weight:1,bend:0,age:0,target};
 reset();
 for(let n=0;n<=210;n++){
  const t=n/30;play.age=t;play.bend=Math.min(1,Math.max(0,Math.sin(Math.PI*t/7)*1.5));
  avatar.update({visible:true,x:0,z:0,yaw:0,dt,play});
  sample('kneel-reach',t,null);
 }
 jumps(['kneel-reach']);
 return result;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])
 writeFileSync('tools/palms/transition-measurements.json',JSON.stringify(await measureTransitions(),null,2));
