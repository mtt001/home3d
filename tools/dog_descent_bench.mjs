// Run under the shared heavy lock. Compare identical starts on two module roots.
import {performance} from 'node:perf_hooks';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {loadSculpts,visitStart} from './dog_descent_probe.mjs';

const baseline=process.env.DOG_BASELINE_ROOT;
if(!baseline)throw Error('DOG_BASELINE_ROOT must identify the baseline docs directory');
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const dogs=model.furniture.filter(f=>f.category==='dog');
const sculpts=process.env.DOG_BENCH_PROCEDURAL?null:await loadSculpts();
const groups=[];
for(const url of [pathToFileURL(baseline.replace(/\/$/,'')+'/'),new URL('../docs/',import.meta.url)]){
  const {makeDogRig}=await import(new URL('dog_rig.js',url));
  const {sofaSeats,beginVisit,beginBedVisit,visitPose}=await import(new URL('dog_sofa.js',url));
  const {bedPlace}=await import(new URL('life_night.js',url));
  const cases=[];
  for(const f of model.furniture.filter(f=>['daybed','armchair'].includes(f.category))){
    for(const [i,ordinary] of sofaSeats(f,model.version).entries()){
      const kinds=f.category==='daybed'?['ordinary','night']:['chair'];
      for(const kind of kinds)for(const [di,dog] of dogs.entries())for(const called of [false,true])
        for(const seed of [0,1]){
          const place=kind==='night'?bedPlace(f,i):null;
          const slot=place?{...place,approach:place.takeoff,key:'bed:'+i}:ordinary;
          cases.push({kind,di,dog,called,seed,slot,place});
        }
    }
  }
  groups.push({makeDogRig,beginVisit,beginBedVisit,visitPose,cases});
}
const dt=1/60;
function run(g){
  const result={};
  for(const c of g.cases){
    const {kind,di,dog,called,seed,slot,place}=c;
    const {from,random}=visitStart(slot,seed);
    const v=place?g.beginBedVisit(place,from,{key:slot.key}):g.beginVisit(slot,from,random,false,null);
    v.careful=di===1;
    const {root,update}=g.makeDogRig(T,dog);
    if(sculpts)root.userData.mountSculpt(sculpts[di?'sara':'maji']);
    const feed=p=>{root.position.y=p.elevation||0;root.userData.airborne=!!p.airborne;update(dt,p);};
    for(let n=0;n<60;n++)feed({...from,heading:v.landing,state:'stand',elevation:0});
    for(let n=0;n<1200&&!['sleep','perch','watch'].includes(v.phase);n++)feed(g.visitPose(v,dt,false,false));
    if(!['sleep','perch','watch'].includes(v.phase))throw Error('visit did not settle');
    for(let n=0;n<90;n++)feed(g.visitPose(v,dt,false,false));
    v.leaving=true;v.userExit=called;
    const start=performance.now();let frames=0,done=false;
    for(let n=0;n<400;n++){
      const p=g.visitPose(v,dt,false,false);
      if(!p){done=true;break;}
      feed(p);frames++;
    }
    const ms=performance.now()-start;
    if(!done)throw Error('descent did not finish');
    const r=result[kind]??={ms:0,frames:0};r.ms+=ms;r.frames+=frames;
  }
  return result;
}
for(let i=0;i<2;i++)for(const g of groups)run(g);
const samples=[[],[]];
for(let i=0;i<8;i++)for(const j of i%2?[1,0]:[0,1])samples[j].push(run(groups[j]));
const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[3]+b[4])/2;};
for(const kind of ['ordinary','night','chair']){
  const perFrame=samples.map(rows=>median(rows.map(r=>r[kind].ms/r[kind].frames)));
  const total=samples.map(rows=>median(rows.map(r=>r[kind].ms)));
  console.log(JSON.stringify({kind,sculpt:!!sculpts,baselineMs:total[0],candidateMs:total[1],
    baselineMsPerFrame:perFrame[0],candidateMsPerFrame:perFrame[1],ratio:perFrame[1]/perFrame[0],
    samples:samples.map(rows=>rows.map(r=>r[kind]))}));
}

// Both sculpted dogs, including their shared brain. Replay the same input at
// 60 Hz, keeping mesh loading, rig creation and initial placement out of time.
const scenes=[];
for(const url of [pathToFileURL(baseline.replace(/\/$/,'')+'/'),new URL('../docs/',import.meta.url)]){
  const {makeDogBrain}=await import(new URL('dog_brain.js',url));
  const {applyKitchenPhoto}=await import(new URL('kitchen_photo.js',url));
  scenes.push({makeDogBrain,applyKitchenPhoto,makeDogRig:groups[scenes.length].makeDogRig});
}
function walk({makeDogBrain,makeDogRig,applyKitchenPhoto}){
  let ms=0,frames=0;
  for(const seed of [4,13,32,39,93,249]){
    const items=applyKitchenPhoto(model.furniture.map(f=>({...f,visible:true})));
    const brain=makeDogBrain(model,items,{seed,storage:null});
    const rigs=items.filter(f=>f.category==='dog').map((d,i)=>{
      const rig=makeDogRig(T,d);
      if(sculpts)rig.root.userData.mountSculpt(sculpts[i?'sara':'maji']);
      return rig;
    });
    const points=[{x:600,y:420},{x:680,y:480},{x:480,y:510},{x:560,y:550}];
    let owner=points[seed%4],target=0,start;
    for(let n=-90;n<600;n++){
      if(n===0)start=performance.now();
      const p=points[target%4],dx=p.x-owner.x,dy=p.y-owner.y;
      const k=Math.min(1,100*dt/(Math.hypot(dx,dy)||1));
      owner={x:owner.x+dx*k,y:owner.y+dy*k,yaw:Math.atan2(dx,-dy)};
      if(k===1)target++;
      brain.setLivingRoom({hour:10,life:true,owner,ownerPath:[p],dogLife:true,dogPair:true});
      for(const [i,pose] of brain.update(dt).entries()){
        const {root,update}=rigs[i];
        root.position.y=pose.elevation||0;
        root.userData.airborne=!!pose.airborne;
        update(dt,pose);
        root.updateMatrixWorld(true);
      }
    }
    ms+=performance.now()-start;frames+=600;
  }
  return ms/frames;
}
for(const scene of scenes)walk(scene);
const walking=[[],[]];
for(let i=0;i<8;i++)for(const j of i%2?[1,0]:[0,1])walking[j].push(walk(scenes[j]));
const [before,after]=walking.map(median);
console.log(JSON.stringify({kind:'two dogs walking',sculpt:!!sculpts,baselineMsPerFrame:before,
  candidateMsPerFrame:after,ratio:after/before,samples:walking}));
