import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../motion_fixture.mjs';
import {station} from '../../docs/owner_life.js';
import {createNav} from '../../docs/fpv_nav.js';
const model=JSON.parse(readFileSync(new URL('../../docs/model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
const durations={towel:7,wash:42.55,chair:7,tv:90,music:90,read:90,pad:90,desk:90,eat:45};
export async function measureLife(ids=Object.keys(durations)){
const {avatar,bone,THREE:T}=await load();
const V=()=>new T.Vector3(),Q=()=>new T.Quaternion(),v=V(),a=V(),e=V(),w=V(),f=V(),u=V(),x=V(),normal=V(),cross=V(),q=Q(),inv=Q(),d=180/Math.PI;
const torso=bone('torso'),arms=['l','r'].map(s=>({s,upper:bone('upperarm'+s),lower:bone('lowerarm'+s),palm:bone('palm'+s),twist:bone('forearm-twist-'+s+'-3'),last:V()}));
const pos=(b,o)=>o.setFromMatrixPosition(b.matrixWorld);
const result={};
for(const id of ids){
 const s=id==='chair'?{end:{x:0,y:0},yaw:0}:station(id,model.furniture,nav,nav.spawn());
 if(!s){result[id]={error:'no station'};continue;}
 const opts={visible:true,dt:1/30,x:s.end.x,z:s.end.y,yaw:s.yaw||0,seated:!!s.seat,seatOffset:s.seat?.seatOffset};
 const life={...s,id,choreography:true,weight:1,t:0};
 avatar.hide();
 for(let j=0;j<40;j++)avatar.update(id==='chair'?{...opts,seated:false}:{...opts,life});
 const out=result[id]={l:{},r:{}};
 const speeds=[[],[]];
 for(let n=0;n<=Math.ceil(durations[id]*30);n++){
  life.t=n/30;
  avatar.update(id==='chair'?{...opts,seated:life.t>=.5&&life.t<3.5,seatOffset:45}:{...opts,life});avatar.root.updateMatrixWorld(true);
  x.set(1,0,0).applyQuaternion(torso.getWorldQuaternion(q));
  for(let i=0;i<2;i++){
   const arm=arms[i],r=out[arm.s];
   const note=(k,z)=>{if(!Number.isFinite(z))throw Error(id+k);if(!r[k]||z>r[k][0])r[k]=[z,life.t];};
   pos(arm.upper,a);pos(arm.lower,e);pos(arm.palm,w);
   u.copy(e).sub(a).normalize();f.copy(w).sub(e).normalize();
   note('flare',Math.asin(Math.min(1,Math.max(0,u.dot(x)*(i?-1:1))))*d);
   inv.copy(arm.palm.getWorldQuaternion(q)).invert();v.copy(f).applyQuaternion(inv);
   note('extension',Math.max(0,-Math.atan2(v.z,v.y)*d));
   note('side',Math.asin(Math.min(1,Math.abs(v.x)))*d);
   note('twist',2*Math.acos(Math.min(1,Math.abs(arm.twist.quaternion.w)))*d);
   normal.set(0,0,1).applyQuaternion(arm.upper.getWorldQuaternion(q));
   note('backward',Math.max(0,-Math.asin(Math.min(1,Math.max(-1,cross.crossVectors(u,f).dot(normal)*(i?1:-1))))*d));
   if(n)speeds[i].push(w.distanceTo(arm.last)*30);
   arm.last.copy(w);
  }
 }
 for(let i=0;i<2;i++)for(let n=1;n<speeds[i].length-1;n++){
  const z=speeds[i][n]/Math.max(1,(speeds[i][n-1]+speeds[i][n+1])/2),r=out[arms[i].s];
  if(!r.jump||z>r.jump[0])r.jump=[z,(n+1)/30];
 }
}
return result;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1])
 writeFileSync('tools/palms/life-measurements.json',JSON.stringify(await measureLife(process.argv.slice(2).length?process.argv.slice(2):undefined),null,2));
