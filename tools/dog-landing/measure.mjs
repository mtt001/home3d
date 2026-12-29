import {readFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {makeDogRig} from '../../docs/dog_rig.js';
import {sofaSeats,beginVisit,beginBedVisit,visitPose} from '../../docs/dog_sofa.js';
import {bedPlace} from '../../docs/life_night.js';
const model=JSON.parse(readFileSync(new URL('../../docs/model.json',import.meta.url)));
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE).href);
const item=id=>model.furniture.find(f=>f.id===id);
const names=['front-near','front-far','rear-near','rear-far'];
const r=n=>Number.isFinite(n)?+n.toFixed(3):null;
export function landing(id,kind,hz){
 const dog=item(id),dt=1/hz,{root,update}=makeDogRig(T,dog),body=root.getObjectByName('body');
 const hips=names.map(n=>root.getObjectByName(n+'-hip'));
 let v,from;
 if(kind==='bed'){
  const place=bedPlace(model.furniture.find(f=>f.category==='daybed'),0);
  from=place.takeoff;v=beginBedVisit(place,from,{key:'bed:0'});
 }else{
  const slot=sofaSeats(item(kind==='chair'?'客廳-1':'客廳-2'),model.version)[0];
  from=slot.approach;v=beginVisit(slot,from,()=>.7,false,null);
 }
 v.careful=id==='狗-2';
 const origin={x:from.x,y:from.y};
 let p={...from,heading:v.landing,state:'stand',elevation:0,speed:0};
 function feed(){
  root.position.set(p.x-origin.x,p.elevation||0,p.y-origin.y);
  root.rotation.y=-p.heading;root.userData.airborne=!!p.airborne;
  update(dt,{...p,x:p.x-origin.x,y:p.y-origin.y,rigOrigin:origin});root.updateMatrixWorld(true);
 }
 for(let i=0;i<hz;i++)feed();
 for(let i=0;i<hz*40&&!['sleep','perch','watch'].includes(v.phase);i++){p=visitPose(v,dt,false,false);feed();}
 for(let i=0;i<hz*2;i++){p=visitPose(v,dt,false,false);feed();}
 v.leaving=true;
 let prevH=null,prevBody=null,prevPitch=null,front=null,hind=null,base=null,minimum=Infinity;
 let low=0,slide=0,delta=0,pitchStep=0,recover=null,bottom=null,release=null;
 const contacts=[null,null,null,null],anchors=[null,null,null,null];
 for(let i=0;i<hz*5;i++){
  const next=visitPose(v,dt,false,false);
  if(!next&&release===null)release=i*dt;
  p=next||{...p,elevation:0,jump:null,feet:null,landClock:null,landingEnabled:false,sofa:undefined,airborne:false,state:'stand',speed:0};
  feed();
  const hs=hips.map(h=>root.userData.lowest(h));
  const pads=hips.map((h,j)=>new T.Vector3((id==='狗-1'?24:23)*(j<2?.045:-.023),-dog.h*.401,0).applyMatrix4(h.matrixWorld));
  const bp=body.localToWorld(new T.Vector3(0,dog.h*.52,0)),pitch=body.rotation.z;
  const active=p.feet?.down&&p.feet.progress>.6||release!==null;
  if(active){
   if(prevBody){delta=Math.max(delta,bp.distanceTo(prevBody));pitchStep=Math.max(pitchStep,Math.abs(pitch-prevPitch));}
   hs.forEach((y,j)=>{
    low=Math.min(low,y);
    if(prevH&&y<=1&&Math.abs(y-prevH[j])*hz<5&&contacts[j]===null){
     contacts[j]=i*dt;anchors[j]=pads[j].clone();
    }
    if(anchors[j]&&y<=1)slide=Math.max(slide,Math.hypot(pads[j].x-anchors[j].x,pads[j].z-anchors[j].z));
   });
   if(front===null&&contacts.slice(0,2).some(x=>x!==null)){front=i*dt;base=bp.y;}
   if(hind===null&&contacts.slice(2).some(x=>x!==null))hind=i*dt;
   if(front!==null&&i*dt<=front+.5){
    if(bp.y<minimum){minimum=bp.y;bottom=i*dt;}
    if(bottom!==null&&i*dt>bottom&&bp.y>=base-.5&&minimum<base-1&&recover===null)recover=i*dt-front;
   }
  }
  prevH=hs;prevBody=bp;prevPitch=pitch;
  if(release!==null&&i*dt>release+.65)break;
 }
 return {id,kind,hz,contacts:contacts.map(r),lag:r(hind-front),dip:r(base-minimum),recover:r(recover),low:r(low),slide:r(slide),bodyStep:r(delta),pitchStep:r(pitchStep),release:r(release)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 for(const hz of [30,60])for(const id of ['狗-1','狗-2'])for(const kind of ['sofa','bed','chair'])console.log(JSON.stringify(landing(id,kind,hz)));
}
