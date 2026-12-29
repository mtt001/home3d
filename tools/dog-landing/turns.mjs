import {readFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
const root=process.env.DOG_ROOT||fileURLToPath(new URL('../..',import.meta.url));
const {makeDogBrain}=await import(pathToFileURL(root+'/docs/dog_brain.js').href);
const {makeDogRig}=await import(pathToFileURL(process.env.DOG_RIG_MODULE||root+'/docs/dog_rig.js').href);
const model=JSON.parse(readFileSync(root+'/docs/model.json'));
export async function turns(){
 const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 let seed=38;const R=()=>(seed=seed*48271%2147483647)/2147483647;
 const out=[];
 for(const id of ['狗-1','狗-2']){
  const m={routes:0,turns:0,fastTurns:0,maxError:0,maxFastError:0,fastMisaligned:0,rigFastError:0,rigFastMisaligned:0,rigRate:0,maxRate:0,lean:0,slowBefore:0};
  for(let k=0;k<70;k++){
   const data=structuredClone(model),b=makeDogBrain(data,data.furniture,{seed:k});
   const dogs=data.furniture.filter(f=>f.category==='dog'),dog=dogs.find(d=>d.id===id);
   const start=b.playPoint({x:650+R()*260,y:100+R()*430}),goal=b.playPoint({x:650+R()*260,y:100+R()*430});
   Object.assign(dog,start);b.update(1/60);
   if(!b.setChaseTarget(id,goal))continue;
   m.routes++;
   const rig=makeDogRig(T,dog),dt=1/60;
   let prev={...b.poses.find(p=>p.id===id)},lastDir=null,history=[],priorYaw=null;
   for(let i=0;i<1800;i++){
    b.update(dt);const p=b.poses.find(q=>q.id===id);
    const dx=p.x-prev.x,dy=p.y-prev.y,d=Math.hypot(dx,dy);
    const rate=Math.abs(wrap(p.heading-prev.heading))/dt;
    m.maxRate=Math.max(m.maxRate,rate);
    rig.update(dt,{...p,x:p.x,y:p.y});
    m.lean=Math.max(m.lean,Math.abs(rig.root.getObjectByName('body').rotation.x));
    const yaw=-rig.root.rotation.y;
    if(priorYaw!==null&&!p.sofa)m.rigRate=Math.max(m.rigRate,Math.abs(wrap(yaw-priorYaw))/dt);
    priorYaw=yaw;
    if(d>.001){
     const dir=Math.atan2(dy,dx),error=Math.abs(wrap(p.heading-dir));
     m.maxError=Math.max(m.maxError,error);
     if(d/dt>=50){const re=Math.abs(wrap(yaw-dir));m.rigFastError=Math.max(m.rigFastError,re);if(re>25*Math.PI/180)m.rigFastMisaligned++;m.maxFastError=Math.max(m.maxFastError,error);if(error>25*Math.PI/180)m.fastMisaligned++;}
     if(lastDir!==null&&Math.abs(wrap(dir-lastDir))>Math.PI/3){
      m.turns++;const before=history.slice(-30),v0=before[0]?.speed||0,v1=d/dt;
      if(v0>50){m.fastTurns++;if(v1<v0)m.slowBefore++;}
     }
     lastDir=dir;
    }
    history.push({speed:d/dt});if(history.length>30)history.shift();
    prev={x:p.x,y:p.y,heading:p.heading};if(Math.hypot(p.x-goal.x,p.y-goal.y)<15)break;
   }
  }
  out.push({id,...m,maxErrorDegrees:+(m.maxError*180/Math.PI).toFixed(2),maxFastErrorDegrees:+(m.maxFastError*180/Math.PI).toFixed(2),rigFastErrorDegrees:+(m.rigFastError*180/Math.PI).toFixed(2),maxRate:+m.maxRate.toFixed(3),lean:+m.lean.toFixed(4)});
 }
 return out;
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify(await turns(),null,2));
