// Print 60 Hz posture traces as CSV. Horizontal speed is in cm/s.
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
const {makeDogRig}=await import(process.env.DOG_RIG_MODULE||'../docs/dog_rig.js');
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
const dt=1/60,names=['FL','FR','HL','HR'];
console.log('dog,activity,time,paw,height_cm,horizontal_speed_cm_s,state,hip_shift_cm');
const dogs=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url))).furniture.filter(d=>d.category==='dog');
for(const dog of dogs){
 for(const action of ['sit','lie','get up']){
  const {root,update}=makeDogRig(T,dog),hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
  const last=hips.map(()=>new T.Vector3()),p=new T.Vector3();
  for(let frame=0;frame<300;frame++){
   const state=action==='get up'?(frame<30?'stand':frame<120?'down':'stand'):frame<30?'stand':action==='sit'?'sit':'down';
   update(dt,{state,speed:0,x:0,y:0,heading:0});root.updateMatrixWorld(true);
   hips.forEach((hip,k)=>{
    p.set(dog.w*(k<2?.045:-.023),-dog.h*.401,0).applyMatrix4(hip.matrixWorld);
    const horizontal=frame?Math.hypot(p.x-last[k].x,p.z-last[k].z)/dt:0;
    const height=root.userData.lowest(hip);
    const shift=root.userData.postureHipShift?.[k]||0;
    console.log([dog.id==='狗-1'?'瑪吉':'莎拉',action,(frame*dt).toFixed(3),names[k],height.toFixed(3),horizontal.toFixed(3),root.userData.postureSwing[k]?'swinging':'planted',shift.toFixed(3)].join(','));
    last[k].copy(p);
   });
  }
 }
}
