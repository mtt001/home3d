import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import * as looks from './dog_looks.js';
import {beginVisit,visitPose,sofaSeats} from './dog_sofa.js';
import {transitions,gaitReleaseFrames,lyingDown} from './dog_steps.test.mjs';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE';
export async function run(T,id,scenario,nap=0,record=()=>{},frame=null,postureOnly=false,limit=Infinity){
  const {root,update}=makeDogRig(T,{id});
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const b=readFileSync(new URL(DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
  root.userData.mountSculpt(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''),looks);
  const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
  const base=hips.map(h=>h.position.clone());
  const meshes=hips.map(h=>h.getObjectByName('sculpt-'+h.name).children[0]);
  const ids=meshes.map(m=>{
    const a=m.geometry.attributes.position.array,out=[];
    for(let j=0;j<a.length;j+=3)if(a[j+1]<-12)out.push(j);
    return out;
  });
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const slot=sofaSeats(model.furniture.find(f=>f.category==='daybed'))[0];
  const visit=beginVisit(slot,slot.approach,()=>.5,false);visit.phase='sleep';visit.age=0;visit.loaf=nap===2;
  const surface=visitPose(visit,0,false,false).surface;
  const sofa=scenario==='sofa',pair=transitions[scenario],speed=pair?(pair[1].speed||0):scenario==='walk'?35:100;
  if(sofa)root.position.y=slot.height;
  for(let i=0;i<120;i++)update(1/60,{...(pair?pair[0]:sofa?{state:'down',sofa:false}:{state:'stand',standImmediate:true}),
    x:sofa?slot.seat.x:0,y:sofa?slot.seat.y:0,heading:sofa?visit.heading:0,
    ...(sofa?{surface,rigOrigin:{x:0,y:0},elevation:slot.height}:{})});
  let x=0,z=0,heading=0,phase=0;
  const marks=hips.map(()=>null),intervals=hips.map(()=>null),stats=hips.map(()=>({slide:0,floor:Infinity,contacts:0}));
  for(let i=0;i<Math.min(pair?Math.max(121,Number.isFinite(limit)?limit:121):810,limit);i++){
    const t=i/60;let pose;
    if(pair){
      const v=speed*Math.min(1,i/21);x+=v/60;phase+=v/60*2*Math.PI/35;
      pose={...(scenario==='interrupted'&&i>=15?{state:i<30?'sit':'down'}:pair[1]),
        x,y:0,heading:0,speed:v,phase,actionTime:t};
    }else if(sofa){
      const sleep=t>=.35&&t<.8||t>=1.1;
      pose={state:'down',sofa:sleep?'sleep':false,nap,x:slot.seat.x,y:slot.seat.y,
        heading:visit.heading||0,elevation:slot.height,
        surface,rigOrigin:{x:0,y:0}};
      root.position.y=slot.height;
    }else{
      const v=speed*Math.min(1,Math.max(0,t-1.5)/.35);
      if(t>=1.5)heading+=.7/60;
      x+=Math.cos(heading)*v/60;z+=Math.sin(heading)*v/60;phase+=v/60*2*Math.PI/35;
      pose={state:t<1.5?'stand':scenario,x,y:z,heading,speed:v,phase};
    }
    update(1/60,pose);root.updateMatrixWorld(true);
    const samples=[];
    meshes.forEach((m,k)=>{
      const a=m.geometry.attributes.position.array,e=m.matrixWorld.elements,s=stats[k];
      let low=Infinity,px=0,pz=0,n=0;
      for(const j of ids[k])low=Math.min(low,a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]);
      for(const j of ids[k])if(a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]<=low+.35){
        px+=a[j]*e[0]+a[j+1]*e[4]+a[j+2]*e[8]+e[12];
        pz+=a[j]*e[2]+a[j+1]*e[6]+a[j+2]*e[10]+e[14];n++;
      }
      px/=n;pz/=n;
      const seat=surface.support,dx=px-seat.x,dz=pz-seat.y,c=Math.cos(seat.angle||0),sn=Math.sin(seat.angle||0);
      const onSeat=Math.abs(dx*c+dz*sn)<=seat.w/2&&Math.abs(-dx*sn+dz*c)<=seat.d/2;
      const floor=sofa?(onSeat?slot.height:0):root.position.y;
      if(frame){
        samples.push({x:px,z:pz,y:low-root.position.y,worldY:low,
          support:floor,hipOffset:hips[k].position.distanceTo(base[k])});
      }
      s.floor=Math.min(s.floor,root.userData.lowest(hips[k])-floor);
      const release=gaitReleaseFrames[id+'/'+scenario]?.[k];
      if(postureOnly&&release!==undefined&&i>release){
        if(intervals[k])record(intervals[k]);
        intervals[k]=marks[k]=null;
        return;
      }
      if(low-floor<=.5){
        marks[k]??={x:px,z:pz};
        if(!intervals[k])intervals[k]={paw:k,from:t,to:t,path:0,excursion:0,lastX:px,lastZ:pz};
        const interval=intervals[k];
        interval.to=t;interval.path+=Math.hypot(px-interval.lastX,pz-interval.lastZ);
        interval.lastX=px;interval.lastZ=pz;
        interval.excursion=Math.max(interval.excursion,Math.hypot(px-marks[k].x,pz-marks[k].z));
        s.contacts++;s.slide=Math.max(s.slide,interval.excursion);
      }else {
        if(intervals[k])record(intervals[k]);
        intervals[k]=null;marks[k]=null;
      }
    });
    if(frame){
      const m=root.getObjectByName('body-merged-sculpted-ribcage-waist-haunch-neck');
      const a=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
      let low=Infinity;
      for(let j=0;j<a.length;j+=3)low=Math.min(low,a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]);
      frame({t,body:low-root.position.y,paws:samples});
    }
  }
  for(const interval of intervals)if(interval)record(interval);
  return stats;
}
if(modulePath&&process.argv[1]===fileURLToPath(import.meta.url))for(const id of ['狗-1','狗-2'])for(const [scenario,nap] of [['sofa',0],['sofa',1],['sofa',2],...Object.keys(transitions).filter(k=>k!=='sofa-down'&&k!=='down-chase').map(k=>[k,0])]){
  test(id+' '+scenario+' '+nap+' retains each loaded paw on its support',{skip},async()=>{
    const T=await import(pathToFileURL(modulePath).href),stats=await run(T,id,scenario,nap,()=>{},null,true);
    for(const [i,s] of stats.entries()){
      if(i<2&&lyingDown.includes(scenario))continue;
      if(scenario!=='sofa')assert.ok(s.contacts>0,id+' '+scenario+' '+i+' has no contact');
      assert.ok(s.slide<=1.5,id+' '+scenario+' '+i+' slide '+s.slide);
      assert.ok(s.floor>=-.5,id+' '+scenario+' '+i+' floor '+s.floor);
    }
    if(scenario==='sofa')assert.ok(stats.some(s=>s.contacts>0),id+' sofa has no support');
  });
}
