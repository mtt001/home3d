import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const rootURL=process.env.DOG_MODULE_ROOT
  ?pathToFileURL(process.env.DOG_MODULE_ROOT.replace(/\/$/,'')+'/')
  :new URL('../docs/',import.meta.url);
const {makeDogRig,DOG_SCULPT}=await import(new URL('dog_rig.js',rootURL));
const {sofaSeats,beginVisit,beginBedVisit,visitPose,blankets,blanketThickness}=await import(new URL('dog_sofa.js',rootURL));
const {bedPlace}=await import(new URL('life_night.js',rootURL));
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=await import(pathToFileURL(modulePath).href);
const model=JSON.parse(readFileSync(new URL('model.json',rootURL)));
export const dogs=model.furniture.filter(f=>f.category==='dog');
const names=['front-near','front-far','rear-near','rear-far'];
// Rectangles are in the furniture's local x/z frame, matching the seat mesh builders.
// Obstacles above the cushion are checked separately from the support surface.
export function surfaces(f,version){
  const {w,d,h,category:k}=f,base=f.elev||0;
  const rect=(x,z,w,d,y)=>({x,z,w,d,y:base+y});
  let top=[],obstacles=[];
  if(k==='daybed'){
    top=[rect(0,0,w,d,22),rect(0,0,w-4,d-4,36),rect(w/2-6,0,12,d,40),
      ...blankets.map(([,x,z,bw,bd])=>rect(x,z,Math.min(bw,w-16),Math.min(bd,d/3),38+blanketThickness(z)/2)),
      rect(30,28,10,28,47),{x:-6,z:d/2-16,w:w-26,radius:12,y:base+46}];
    obstacles=[rect(w/2-6,0,12,d,40)];
  }else if(k==='sofa'){
    top=[rect(0,0,w,d,h*.5)];
    obstacles=[rect(0,-d*.375,w,d*.25,h),...[-1,1].map(s=>rect(s*w*.46,0,w*.08,d,h*.8))];
  }else if(k==='armchair'){
    top=[rect(0,4,w-10,d-14,46),rect(0,5.5,w-14,d-31,48.65)];
    obstacles=[{...rect(0,-d/2+6,w-12,5,h),bottom:42+base},...[-1,1].map(s=>({...rect(s*(w/2-3),0,5,d-6,64),bottom:60+base}))];
  }else if(k==='woodchair'){
    top=[rect(0,-d*.05,w,d*.9,46.5),rect(0,-d*.05,w-6,d*.7,50.5)];
    obstacles=[{...rect(0,d/2-2,w,4,h),bottom:45+base}];
  }else if(k==='foldchair'){
    const half=Math.min(w/2-3,19),span=Math.min(d/2-8,17);
    top=[rect(0,1,2*half-3,2*span-1,53.5)];
    obstacles=[{...rect(0,-span-3,2*half,5,h),bottom:53.5+base}];
  }else if(k==='chair'){
    const seat=Math.min(46,h*.5),floral=version==='v11'&&f.id==='客廳掃描-5';
    top=floral?[rect(0,0,w-6,d*.72,seat+6.5)]:[rect(0,0,w,d,seat+3)];
    obstacles=[{...rect(0,(floral?1:-1)*(d/2-2.5),w,5,h),bottom:seat+base}];
  }
  return {top,obstacles};
}
// Signed distance to a solid box, in the same local frame as the cushion.
export function boxDistance(f,r,p){
  const a=f.angle||0,c=Math.cos(a),s=Math.sin(a),dx=p.x-f.x,dz=p.z-f.y;
  const x=dx*c+dz*s,z=-dx*s+dz*c;
  const qx=Math.abs(x-r.x)-r.w/2,qz=Math.abs(z-r.z)-r.d/2;
  const qy=Math.max((r.bottom??(f.elev||0))-p.y,p.y-r.y);
  return Math.hypot(Math.max(0,qx),Math.max(0,qy),Math.max(0,qz))+
    Math.min(0,Math.max(qx,qy,qz));
}
export function surfaceHeight(f,rects,x,z){
  const a=f.angle||0,c=Math.cos(a),s=Math.sin(a),dx=x-f.x,dz=z-f.y;
  const u=dx*c+dz*s,v=-dx*s+dz*c;
  let y=0;
  for(const r of rects)if(Math.abs(u-r.x)<=r.w/2&&Math.abs(v-r.z)<=(r.radius??r.d/2))
    y=Math.max(y,r.y+(r.radius?Math.sqrt(Math.max(0,r.radius**2-(v-r.z)**2)):0));
  return y;
}
export function scenarios(){
  const list=[];
  for(const f of model.furniture){
    const slots=sofaSeats(f,model.version);
    if(!['daybed','armchair'].includes(f.category))continue;
    for(const [i,slot] of slots.entries()){
      if(f.category==='daybed'){
        const place=bedPlace(f,i);
        list.push({f,index:i,kind:'ordinary',slot});
        list.push({f,index:i,kind:'night',slot:{...place,seat:place.seat,approach:place.takeoff,key:f.id+':'+i},bed:true});
      }else list.push({f,index:i,kind:'chair',slot});
    }
  }
  return list;
}
export async function loadSculpts(){
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)));
  const out={};
  for(const key of ['maji','sara']){
    const b=readFileSync(new URL(DOG_SCULPT[key].url,rootURL));
    out[key]=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  }
  return out;
}
// Match navigation arrivals across the baseline and candidate.
export function visitStart(slot,seed){
  let state=(seed+1)*16807;
  const random=()=>{state=state*48271%2147483647;return state/2147483647;};
  const a=Math.atan2(slot.seat.y-slot.approach.y,slot.seat.x-slot.approach.x);
  const side=seed?16*(random()-.5):0,along=seed?8*(random()-.5):0;
  const from={x:slot.approach.x+along*Math.cos(a)-side*Math.sin(a),
    y:slot.approach.y+along*Math.sin(a)+side*Math.cos(a)};
  return {from,random};
}
export function measure({dog,scenario,called=false,seed=0,sculpt=null}){
  const {f,slot,bed}=scenario,{root,update}=makeDogRig(T,dog);
  if(sculpt)root.userData.mountSculpt(sculpt);
  const {from,random}=visitStart(slot,seed);
  const v=bed?beginBedVisit(slot,from,{key:slot.key,bedAngle:f.angle||0}):beginVisit(slot,from,random,false,null);
  v.careful=dog===dogs[1];
  const {top,obstacles}=surfaces(f,model.version);
  // The pillow is measured separately. The owner is relocating the second
  // bed place, so its existing pillow overlap remains visible in the report.
  const withoutPillow=top.filter(r=>!r.radius);
  const hips=names.map(n=>root.getObjectByName(n+'-hip')),body=root.getObjectByName('body');
  const dt=1/60,point=new T.Vector3(),pad=new T.Vector3(),centre=new T.Vector3();
  let p={...from,heading:v.landing,state:'stand',elevation:0},prev=null,prevBody=null;
  const r={under:0,contactUnder:0,extension:0,pawStep:0,bodyStep:0,chairClearance:Infinity,fore:null,hind:null,chestGive:0,frames:0};
  const feed=()=>{
    root.position.y=p.elevation||0;root.userData.airborne=!!p.airborne;
    update(dt,p);root.updateMatrixWorld(true);
  };
  for(let i=0;i<60;i++)feed();
  for(let i=0;i<1200&&!['sleep','perch','watch'].includes(v.phase);i++){p=visitPose(v,dt,false,false);feed();}
  if(!['sleep','perch','watch'].includes(v.phase))throw Error('visit did not settle');
  for(let i=0;i<90;i++){p=visitPose(v,dt,false,false);feed();}
  v.leaving=true;if(called)v.userExit=true;
  let lowChest=Infinity,highChest=-Infinity,done=0,travel=0;
  const start={x:slot.seat.x,y:slot.seat.y};
  for(let i=0;i<400;i++){
    const next=visitPose(v,dt,false,false);
    if(!next){if(++done>12)break;p={...p,sofa:undefined,jump:null,feet:null,steps:null,surface:null,airborne:false,elevation:0,state:'stand',speed:0};}
    else p=next;
    feed();r.frames++;
    travel=Math.max(travel,Math.hypot(p.x-start.x,p.y-start.y));
    const pads=[];
    hips.forEach((hip,k)=>{
      if(p.sofa==='downhill')r.extension=Math.max(r.extension,hip.scale.y);
      const w=dog.w|| (dog===dogs[0]?24:23);
      pad.set(w*(k<2?.045:-.023),-dog.h*.401,0).applyMatrix4(hip.matrixWorld);
      pads.push(pad.clone());
      // Test actual visible leg vertices against the local surface at each vertex.
      let floorLow=Infinity;
      hip.traverse(m=>{
        if(!m.isMesh||!m.layers.mask)return;
        const a=m.geometry.attributes.position;
        for(let n=0;n<a.count;n++){
          point.fromBufferAttribute(a,n).applyMatrix4(m.matrixWorld);
          const floor=surfaceHeight(f,top,point.x,point.z);
          r.contactUnder=Math.max(r.contactUnder,surfaceHeight(f,withoutPillow,point.x,point.z)-point.y);
          if(floor===0)floorLow=Math.min(floorLow,point.y);
          if(floor-point.y>r.under){r.under=floor-point.y;r.underFrame=[i,k,p.sofa||'-',point.x,point.y,point.z,floor];}
        }
      });
      if(floorLow<1.2){
        if(k<2&&r.fore===null)r.fore=i;
        if(k>=2&&r.hind===null)r.hind=i;
      }
      if(prev&&!p.airborne&&!prev.airborne)r.pawStep=Math.max(r.pawStep,pad.distanceTo(prev.pads[k]));
    });
    centre.set(0,dog.h*.52,0).applyMatrix4(body.matrixWorld);
    if(prevBody&&!p.airborne&&!prev?.airborne)r.bodyStep=Math.max(r.bodyStep,centre.distanceTo(prevBody));
    if(r.fore!==null&&i>=r.fore&&i<=r.fore+20){lowChest=Math.min(lowChest,centre.y);highChest=Math.max(highChest,centre.y);}
    // Signed distance from the visible torso to the chair cushion, back and arms.
    if(f.category==='armchair'||f.category==='foldchair'||f.category==='woodchair'||f.category==='chair'){
      body.traverse(m=>{
        if(!m.isMesh||!m.layers.mask||!(m.parent===body||m.parent?.name==='sculpt-body'))return;
        const a=m.geometry.attributes.position;
        for(let n=0;n<a.count;n++){
          point.fromBufferAttribute(a,n).applyMatrix4(m.matrixWorld);
          for(const box of [...top,...obstacles])
            {const distance=boxDistance(f,box,point);
              if(distance<r.chairClearance){r.chairClearance=distance;r.clearFrame=[i,p.sofa||'-',point.x,point.y,point.z,box];}}
        }
      });
    }
    prev={pads,airborne:p.airborne};prevBody=centre.clone();
  }
  r.chestGive=Number.isFinite(lowChest)?highChest-lowChest:0;
  r.finished=done>0;r.travel=travel;
  return r;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const sculpts=process.env.DOG_DESCENT_SCULPT?await loadSculpts():null;
  const seeds=Number(process.env.DOG_DESCENT_SEEDS||8);
  for(const scenario of scenarios())for(const [i,dog] of dogs.entries())for(const called of [false,true])for(let seed=0;seed<seeds;seed++){
    const r=measure({dog,scenario,called,seed,sculpt:sculpts?.[i?'sara':'maji']});
    console.log(JSON.stringify({item:scenario.f.id,kind:scenario.kind,slot:scenario.index,dog:i,called,seed,...r},
      (_,v)=>typeof v==='number'?Number.isFinite(v)?+v.toFixed(3):null:v));
  }
}
