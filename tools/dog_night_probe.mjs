// Night navigation and sculpt contact checks. Set DOG_MODULE_ROOT for a baseline.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {dogs,loadSculpts,measure} from './dog_descent_probe.mjs';
const url=process.env.DOG_MODULE_ROOT?pathToFileURL(process.env.DOG_MODULE_ROOT+'/'):new URL('../docs/',import.meta.url);
const {bedPlace}=await import(new URL('life_night.js',url));
const {makeDogBrain}=await import(new URL('dog_brain.js',url));
const {station}=await import(new URL('owner_life.js',url));
const {createNav}=await import(new URL('fpv_nav.js',url));
const {heldAtEdge}=await import(new URL('life_night.js',url));
const model=JSON.parse(readFileSync(new URL('model.json',url)));
export function nightPaths(){
  const nav=createNav(model,()=>model.furniture),owner=station('sleep',model.furniture,nav,nav.spawn());
  const brain=makeDogBrain(model,structuredClone(model.furniture));
  brain.setLivingRoom({life:true,needs:true,hour:22,owner:owner.seat,
    ownerActivity:{...owner.seat,id:'sleep',itemId:owner.itemId,t:20}});
  brain.update(1/30);
  return [0,1].map(index=>{
    const place=bedPlace(model.furniture.find(f=>f.id===owner.itemId),index);
    const p=place.takeoff, points=[[p.x-.1,p.y-.1],[p.x+.1,p.y-.1],[p.x+.1,p.y+.1],[p.x-.1,p.y+.1]];
    const dog=model.furniture.find(f=>f.id==='狗-'+(index+1)).id;
    const cell=brain.findRoomGoal(dog,points),path=brain.findDogPath(dog,p);
    return {place,cell,path};
  });
}
export function nightMotion(index,dog,called,seed,sculpt,seated=false){
  const f=model.furniture.find(f=>f.category==='daybed'),place=bedPlace(f,index,seated);
  return measure({dog,called,seed,sculpt,scenario:{f,bed:true,slot:{...place,approach:place.takeoff,key:'bed:'+index}}});
}
export function commandScene(hour,seed){
  const furniture=structuredClone(model.furniture),nav=createNav(model,()=>furniture);
  const id=hour===20?'desk':'sleep',owner=station(id,furniture,nav,nav.spawn());
  const brain=makeDogBrain(model,furniture,{seed});
  let t=20;
  return {brain,get time(){return t;},run(seconds,until=()=>false){
    for(let n=0;n<seconds*30;n++){
      t=id==='sleep'?heldAtEdge(t,1/30):t+1/30;
      brain.setLivingRoom({life:true,needs:true,hour,owner:owner.seat,
        ownerActivity:{...owner.seat,id,itemId:owner.itemId,t}});
      brain.update(1/30);
      if(until())break;
    }
  }};
}

const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE));
const {makeDogRig}=await import(new URL('dog_rig.js',url));
const {beginBedVisit,visitPose}=await import(new URL('dog_sofa.js',url));
const {surfaces,surfaceHeight}=await import('./dog_descent_probe.mjs');
// Sample the visible sculpt against the quilt and the occupied sleeping space.
// The bolster capsule is a simplified envelope. Chair boxes follow the seat and arms.
export function nightClearance(index,dog,called,sculpt,seated=false){
  const bed=model.furniture.find(f=>f.category==='daybed'),place=bedPlace(bed,index,seated);
  const {top}=surfaces(bed,model.version);
  const rig=makeDogRig(T,dog);
  rig.root.userData.mountSculpt(sculpt);
  const v=beginBedVisit(place,place.takeoff,{key:'bed:'+index,bedAngle:bed.angle||0});
  const p=new T.Vector3(),c=Math.cos(bed.angle||0),s=Math.sin(bed.angle||0);
  const chair=model.furniture.find(f=>f.id==='客廳-1'),cc=Math.cos(chair.angle),ss=Math.sin(chair.angle);
  const nav=createNav(model,()=>model.furniture),seat=station('sleep',model.furniture,nav,nav.spawn()).seat;
  const cy=Math.cos(seat.yaw),sy=Math.sin(seat.yaw);
  const result={bolsterGap:Infinity,chairDepth:0,pillowDepth:0,supportUnder:0,ascent:false,descent:false};
  function sample(pose,n){
    rig.root.position.set(pose.x,pose.elevation||0,pose.y);
    rig.root.userData.airborne=!!pose.airborne;
    rig.update(1/60,pose);rig.root.updateMatrixWorld(true);

    rig.root.traverse(m=>{
      if(!m.isMesh||!m.layers.test(rig.root.layers))return;
      let part=m;
      while(part!==rig.root&&!part.name.startsWith('sculpt-'))part=part.parent;
      if(part===rig.root||part.name==='sculpt-harness')return;
      const a=m.geometry.attributes.position;
      for(let i=0;i<a.count;i++){
        p.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);
        const dx=p.x-bed.x,dz=p.z-bed.y,x=c*dx+s*dz,z=-s*dx+c*dz;
        const bolster=Math.hypot(Math.max(0,Math.abs(x+6)-36),p.y-(bed.elev||0)-46,z-79.5)-12;
        result.bolsterGap=Math.min(result.bolsterGap,bolster);
        const cx=p.x-chair.x,cz=p.z-chair.y,u=cc*cx+ss*cz,w=-ss*cx+cc*cz;
        const box=(x,y,z,ax,ay,az)=>Math.min(ax-Math.abs(x),ay-Math.abs(y),az-Math.abs(z));
        result.chairDepth=Math.max(result.chairDepth,
          box(Math.abs(u)-(chair.w/2-3),p.y-62,w,2.5,2,(chair.d-6)/2),
          box(u,p.y-42,w-4,(chair.w-10)/2,4,(chair.d-14)/2));
        const under=surfaceHeight(bed,top,p.x,p.z)-p.y;
        if(under>result.supportUnder){result.supportUnder=under;result.supportHit=[n,pose.sofa,part.name,x,z,p.y];}
        const ox=p.x-seat.x,oz=p.z-seat.y;
        const py=p.y-51.5,px=cy*ox+sy*oz+65,pz=-sy*ox+cy*oz-51;
        if(Math.abs(px)<21&&Math.abs(py)<11.5&&Math.abs(pz)<24){
          const power=2/.58, norm=(Math.abs(px/21)**power+Math.abs(py/11.5)**power+Math.abs(pz/24)**power)**(1/power);
          result.pillowDepth=Math.max(result.pillowDepth,(1-norm)*11.5);
        }
      }
    });
  }
  let n=0;
  for(;n<1200&&!['sleep','watch','perch'].includes(v.phase);n++){
    const pose=visitPose(v,1/60,false,null);
    sample(pose,n);if(pose.sofa==='jump')result.ascent=true;
  }
  for(let k=0;k<90;k++)sample(visitPose(v,1/60,false,null),n++);
  v.leaving=true;v.userExit=called;
  for(let k=0;k<600;k++,n++){
    const pose=visitPose(v,1/60,false,null);
    if(!pose)break;
    sample(pose,n);if(pose.sofa==='downhill')result.descent=true;
  }
  return result;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const sculpts=await loadSculpts(),seeds=Number(process.env.DOG_NIGHT_SEEDS||8);
  console.log(JSON.stringify({paths:nightPaths()}));
  for(const hour of [20,22,2])for(const [i,dog] of dogs.entries()){
    let done=0;
    for(let seed=1;seed<=seeds;seed++){
      const scene=commandScene(hour,seed);
      scene.run(1);
      const job=scene.brain.requestSofa(dog.id);
      if(job)scene.run(40,()=>job.state!=='running');
      if(job?.state==='done')done++;
    }
    console.log(JSON.stringify({hour,dog:i,done,seeds}));
  }
  for(const index of [0,1])for(const [i,dog] of dogs.entries())for(const called of [false,true]){
    const sculpt=sculpts[i?'sara':'maji'];
    console.log(JSON.stringify({index,dog:i,called,...nightClearance(index,dog,called,sculpt)}));
    for(let seed=0;seed<seeds;seed++)
      console.log(JSON.stringify({index,dog:i,called,seed,...nightMotion(index,dog,called,seed,sculpt)}));
  }
}
