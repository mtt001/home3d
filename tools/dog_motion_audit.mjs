// Motion audit at 60 Hz. Distances are cm, angles degrees and jerk cm/s^3.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
const {makeDogRig}=await import(process.env.DOG_RIG_MODULE||'../docs/dog_rig.js');
import {makeDogBrain} from '../docs/dog_brain.js';
import {sofaSeats,beginVisit,visitPose} from '../docs/dog_sofa.js';
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const dogs=model.furniture.filter(x=>x.category==='dog'),dt=1/60;
const names=['front-near','front-far','rear-near','rear-far'];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Alternate baseline and candidate in one process to reduce timing drift.
// DOG_BASELINE_MODULE must identify the baseline rig module.
if(process.argv.includes('--compare')){
 const {makeDogRig:baseline}=await import(process.env.DOG_BASELINE_MODULE);
 const groups=[baseline,makeDogRig].map(make=>dogs.map(d=>make(T,d)));
 const samples=[[],[]];
 const run=rigs=>{
  const p={state:'walk',speed:45,heading:0,phase:0,x:0,y:0};
  const start=performance.now();
  for(let i=0;i<10000;i++){p.x+=45*dt;p.phase+=45*.18*dt;for(const r of rigs)r.update(dt,p);}
  return performance.now()-start;
 };
 for(let i=0;i<3;i++){run(groups[0]);run(groups[1]);}
 for(let i=0;i<8;i++)for(const k of i%2?[1,0]:[0,1])samples[k].push(run(groups[k]));
 const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[3]+b[4])/2;};
 console.log(JSON.stringify({updatesPerDog:10000,baselineMs:median(samples[0]),candidateMs:median(samples[1]),samples},null,2));
 process.exit(0);
}
const rows=[];
for(const dog of dogs){
 const brain=makeDogBrain(model,structuredClone(model.furniture));
 const pad=new T.Vector3(),bp=new T.Vector3();
 for(const activity of ['walk','trot','run','start','stop','turn','walking turn','sit','lie','get up','sofa up','land','sofa off','eat','scratch','shake','beg','pet','sleep','awake']){
  const {root,update}=makeDogRig(T,dog);
  const hips=names.map(n=>root.getObjectByName(n+'-hip')),head=root.getObjectByName('head'),body=root.getObjectByName('body'),tail=root.getObjectByName('tail');
  const joints=[...hips,head,body,tail];
  let x=0,y=0,heading=0,phase=0,prev=null,lastPads=[],lastAngles=null,lastDelta=null,lastVel=null,lastAcc=null,slide=0,under=0,jerk=0,max=[],frozen=Array(7).fill(0),still=Array(7).fill(0);
  const slot=sofaSeats(model.furniture.find(f=>f.id==='客廳-2'),model.version)[0];
  const visit=beginVisit(slot,slot.approach,()=>.7,false,null);visit.careful=dog.id==='狗-2';
  const token={};
  const held=['sit','lie','get up','eat','scratch','shake','beg','pet'].includes(activity);
  if(held){
   const state=activity==='get up'?'down':activity==='sit'||activity==='lie'||activity==='beg'||activity==='pet'?'stand':activity==='eat'?'eat':'stand';
   brain.playHold(dog.id,0,state,false,token);
   if(activity==='scratch'||activity==='shake')brain.playPose(token,{act:activity});
  }
  const pawTravel=[0,0,0,0];
  let leaving=false,lastVisitPose=null;
  if(activity==='sofa off'||activity==='land'){
   for(let n=0;n<600;n++){
    const q=visitPose(visit,dt,false,false);
    if(!q)break;
    lastVisitPose=q;
    root.position.y=q.elevation||0;update(dt,q);root.updateMatrixWorld(true);
    if(activity==='land'&&visit.phase==='jump'&&visit.age>1.25)break;
    if(activity==='sofa off'&&['sleep','perch','watch'].includes(visit.phase)){
     visit.leaving=true;leaving=true;break;
    }
   }
  }
  // Establish a real down pose before measuring a rise. Starting in down
  // on frame zero includes the preceding, unanchored fold in the result.
  if(activity==='get up'){
   for(let n=0;n<120;n++)update(dt,{state:n<30?'stand':'down',speed:0,x:0,y:0,heading:0});
   brain.playPose(token,{state:'stand'});
  }
  for(let i=0;i<240;i++){
   const t=i*dt;
   // Advance the real brain as well as exercising deterministic rig commands.
   if(held&&i===30&&(activity==='sit'||activity==='lie'||activity==='beg'))
     brain.playPose(token,{state:activity==='lie'?'down':'sit'});
   const brainPose=brain.update(dt).find(q=>q.id===dog.id);
   let speed=activity==='walk'?30:activity==='trot'?75:activity==='run'?150:activity==='start'?Math.min(60,Math.max(0,t-.5)*180):activity==='stop'?Math.max(0,60-Math.max(0,t-.5)*180):activity==='walking turn'?45:0;
   if(activity==='turn'||activity==='walking turn')heading+=dt*1.6;
   x+=Math.cos(heading)*speed*dt;y+=Math.sin(heading)*speed*dt;phase+=speed*.18*dt;
   let p={x,y,heading,phase,speed,state:speed?(activity==='run'?'chase':'walk'):'stand'};
   if(held&&brainPose){
    p.state=brainPose.state;
    if(activity==='scratch'||activity==='shake'){p.activity=brainPose.activity;p.actionTime=brainPose.actionTime;}
   }
   if(activity==='beg'){p.playMood='pet';p.consider=true;}
   if(activity==='pet'){p.playMood='pet';p.ownerTalking=true;}
   if(activity==='sleep'){p.sofa='sleep';p.nap=0;p.state='down';}
   if(activity.startsWith('sofa')||activity==='land'){
    if(activity==='sofa off'&&!leaving&&['sleep','perch','watch'].includes(visit.phase)&&t>2){visit.leaving=true;leaving=true;}
    const q=visitPose(visit,dt,false,false);
    if(q){p=q;lastVisitPose=q;}
    else if(lastVisitPose){
     p={x:lastVisitPose.x,y:lastVisitPose.y,heading:lastVisitPose.heading,
       state:'stand',speed:0,elevation:0};
    }
   }
   root.position.y=p.elevation||0;root.userData.airborne=!!p.airborne;
   update(dt,p);root.updateMatrixWorld(true);
   const angles=joints.map(j=>j.quaternion.clone());
   const pads=hips.map((hip,k)=>{
    const width=dog.id==='狗-1'?24:23;
    pad.set(width*(k<2?.045:-.023),-(dog.h||42)*.401,0).applyMatrix4(hip.matrixWorld);
    const s=p.surface;
    const along=s?(pad.x-s.x)*s.dx+(pad.z-s.y)*s.dy:0;
    let floor=0;
    if(s&&along>s.edge+4)floor=s.height;
    else if(!s&&p.sofa==='sleep')floor=0;
    const low=root.userData.lowest(hip);
    return [pad.x,low-floor,pad.z,floor];
   });
   bp.set(0,(dog.h||42)*.52,0).applyMatrix4(body.matrixWorld);
   if(prev){
    const vel=[(bp.x-prev[0])/dt,(bp.y-prev[1])/dt,(bp.z-prev[2])/dt];
    if(lastVel){const acc=vel.map((v,k)=>(v-lastVel[k])/dt);if(lastAcc)jerk=Math.max(jerk,Math.hypot(...acc.map((v,k)=>(v-lastAcc[k])/dt)));lastAcc=acc;}
    lastVel=vel;
    angles.forEach((a,k)=>{
     const d=a.angleTo(lastAngles[k])*180/Math.PI;
     max[k]=Math.max(max[k]||0,d);
     still[k]=d<1e-5?still[k]+dt:0;frozen[k]=Math.max(frozen[k],still[k]);
    });
    pads.forEach((q,k)=>{
     const old=lastPads[k];
     under=Math.max(under,-q[1]);
     if(q[3]===old[3]&&Math.abs(q[1])<.8&&Math.abs(old[1])<.8){
       const d=Math.hypot(q[0]-old[0],q[2]-old[2]);slide+=d;pawTravel[k]+=d;
     }
    });
   }else pads.forEach(q=>{under=Math.max(under,-q[1]);});
   prev=[bp.x,bp.y,bp.z];lastAngles=angles;lastPads=pads;
  }
  rows.push([dog.id==='狗-1'?'瑪吉':'莎拉',activity,slide.toFixed(1),Math.max(...pawTravel).toFixed(1),Math.max(0,under).toFixed(1),max.map(v=>v.toFixed(1)).join('/'),jerk.toFixed(0),names.concat(['head','body','tail']).filter((_,k)=>frozen[k]>1).join(',')||'-']);
 }
}
console.log('| Dog | Activity | Contact travel cm, all paws | Max per paw cm | Below surface cm | Max frame degrees FL/FR/HL/HR/head/body/tail | Max jerk cm/s³ | Frozen >1s |');
console.log('|---|---|---:|---:|---:|---|---:|---|');
for(const r of rows)console.log('| '+r.join(' | ')+' |');
if(process.argv.includes('--bench')){
 const rigs=dogs.map(d=>makeDogRig(T,d)),p={state:'walk',speed:45,heading:0,phase:0,x:0,y:0};
 for(let i=0;i<1000;i++)for(const r of rigs)r.update(dt,p);
 const t=performance.now();
 for(let i=0;i<10000;i++){p.x+=45*dt;p.phase+=45*.18*dt;for(const r of rigs)r.update(dt,p);}
 console.error('10000 updates per dog, two dogs: '+(performance.now()-t).toFixed(1)+' ms');
}
