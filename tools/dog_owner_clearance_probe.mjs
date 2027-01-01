// Seeded owner/dog clearance at the page's 30 Hz setLivingRoom boundary.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=process.env.DOG_MODULE_ROOT?pathToFileURL(process.env.DOG_MODULE_ROOT.replace(/\/$/,'')+'/'):new URL('../docs/',import.meta.url);
const {goRound,steerRoute,consumeRoute}=await import(new URL('fpv_route.js',root));
const {createNav}=await import(new URL('fpv_nav.js',root));
const {applyKitchenPhoto}=await import(new URL('kitchen_photo.js',root));
const brainURL=new URL('dog_brain.js',root);
// Instrument only the measured moves, leaving production code unchanged.
let source=readFileSync(brainURL,'utf8').replace(/from (['"])(\.\/[^'"]+)\1/g,(_,q,p)=>'from '+q+new URL(p,brainURL).href+q);
for(const [needle,label] of [
  [source.includes('a.item.x+=cos(d.h)*step')?'a.item.x+=cos(d.h)*step':'a.item.x+=Math.cos(d.h)*step','yieldStep'],
  ['a.item.x=p.x;a.item.y=p.y;return true','sidestep'],
  [source.includes('a.item.x+=dx*min(1,step/d)')?'a.item.x+=dx*min(1,step/d)':'a.item.x+=dx*Math.min(1,step/d)','guide'],
  [source.includes('a.item.x=nx;a.item.y=ny;')?'a.item.x=nx;a.item.y=ny;':'a.item.x += (p.x - a.item.x) * step / d','route'],
  [source.includes('a.item.x=v.from.x;a.item.y=v.from.y')?'a.item.x=v.from.x;a.item.y=v.from.y':'a.item.x=a.visit.from.x;a.item.y=a.visit.from.y','seat'],
  ['a.item.x=at.x;a.item.y=at.y','place'],
  ['a.item.x=q.x;a.item.y=q.y','place'],
  ['if(next){Object.assign(pose,next);','seat'],
  ['        Object.assign(pose,next);','seat']
]){
  if(!source.includes(needle))throw Error('Missing instrumentation '+label);
  const mark=`globalThis.dogMove?.(a.item.id,'${label}');`;
  if(label==='route')source=source.replace(needle,"globalThis.dogMove?.(a.item.id,a.play?'playRoute':'route');"+needle);
  else if(needle.startsWith('if(next)'))source=source.replace(needle,'if(next){'+mark+'Object.assign(pose,next);');
  else source=source.replace(needle,mark+needle);
}
source=source.replace('v.newExit=true;','globalThis.dogReplan?.(a.item.id);v.newExit=true;');
source=source.replace(/const next=visitPose\((a\.visit|v),dt,blocked\|\|/,(_,v)=>'globalThis.dogVisit?.(a.item.id,'+v+');const next=visitPose('+v+',dt,blocked||');
const {makeDogBrain}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
const M=JSON.parse(readFileSync(new URL('model.json',root)));
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function trial(seed,mode='walk'){
  const saved=Math.random;Math.random=random(seed^0x9e3779b9);
  try{return run(seed,mode);}finally{Math.random=saved;delete globalThis.dogMove;delete globalThis.dogVisit;delete globalThis.dogReplan;}
}
function run(seed,mode){
  const r=random(seed),hour=seed%5===0?23:10;
  const items=applyKitchenPhoto(M.furniture.map(f=>({...f,visible:true})));
  const nav=createNav(M,()=>items),dogs=items.filter(f=>f.category==='dog');
  const starts=[{x:600,y:420},{x:680,y:480},{x:480,y:510},{x:560,y:550},{x:640,y:460}].filter(q=>nav.free(q.x,q.y));
  let p={...starts[seed%starts.length],yaw:r()*Math.PI*2};
  const b=makeDogBrain(M,items,{seed,storage:null});b.setLivingRoom({hour});
  // Sample resting and walking states, including natural sleep at night.
  for(let t=0,n=Math.floor(r()*100);t<n;t++)b.update(.1);
  let seatState=null,seatDog=null,seatExited=false,seatMoved=0,seatTargeted=false,seatPhases=new Set(),seatLeaving=false,seatChecked=false,seatReplanned=false,seatWaited=false;
  if(mode==='seat'||mode.endsWith('Seat')){
    const job=b.requestSofa(dogs[seed%dogs.length].id);
    for(let i=0;i<900&&job?.state==='running';i++)b.update(1/30);
    seatState=job?.state;seatDog=dogs[seed%dogs.length].id;
  }
  // Put him near a real, already animated dog. Never teleport a dog or
  // change its sleep/seat state after the brain has initialized.
  const anchor=(mode==='cross'&&dogs.find((d,i)=>b.poses[i].sofa==='sleep'))||dogs[seed%dogs.length];
  for(let j=0;j<64;j++){
    const angle=r()*Math.PI*2,rad=seed%4===0?16+r()*12:seed%4===1?25+r()*30:45+r()*90;
    const q={x:anchor.x+Math.cos(angle)*rad,y:anchor.y+Math.sin(angle)*rad};
    if(nav.free(q.x,q.y)){p={...q,yaw:r()*Math.PI*2};break;}
  }
  let seatPath=null;
  if(seatDog){
    const dog=dogs.find(d=>d.id===seatDog),pose=b.poses[dogs.indexOf(dog)];
    if(pose.sofa){
      // Cross the real floor landing, using a segment the owner can traverse.
      for(let j=0;j<32&&!seatPath;j++){
        const h=(j+seed%8/8)*Math.PI/16,dx=Math.cos(h)*55,dy=Math.sin(h)*55;
        const a={x:dog.x-dx,y:dog.y-dy},z={x:dog.x+dx,y:dog.y+dy};
        const end=nav.move(a,z.x-a.x,z.y-a.y);
        if(nav.free(a.x,a.y)&&nav.free(z.x,z.y)&&Math.hypot(end.x-z.x,end.y-z.y)<.01){
          p={...a,yaw:Math.atan2(z.x-a.x,-(z.y-a.y))};seatPath=[z,a];seatTargeted=true;
        }
      }
    }
  }
  const path=[];
  if(path&&seatPath){path.push(...seatPath);}
  else if(path){
    let from=p;
    for(let j=0;j<12&&path.length<4;j++){
      const q=starts[Math.floor(r()*starts.length)],end=nav.move(from,q.x-from.x,q.y-from.y);
      if(Math.hypot(end.x-q.x,end.y-q.y)<.01&&Math.hypot(q.x-from.x,q.y-from.y)>50){path.push(q);from=q;}
    }
  }
  const page=mode.startsWith('page'),route=path.slice();
  let speed=0,facing=p.yaw;
  let pi=0,old={...p},prev=b.poses.map(d=>({...d})),min=Infinity,step=0,brainMs=0,maxMs=0;
  const causes={},events=[],seen=new Set(dogs.filter(d=>Math.hypot(d.x-p.x,d.y-p.y)<20).map(d=>d.id));
  const initial=new Set(seen),initialNear=initial.size;
  let sleepingMoved=0,sleepDrift=0,woken=0,nightWoken=0,stepEvent=null;
  globalThis.dogReplan=id=>{if(id===seatDog)seatReplanned=true;};
  globalThis.dogVisit=(id,v)=>{if(id===seatDog){seatPhases.add(v.phase);seatLeaving||=!!v.leaving;seatChecked||=!!v.exitChecked;seatWaited||=!!v.waiting;}};
  // actual starts with an owner step before the brain sees him. announced
  // sends the exact same route one tick before the first step.
  for(let t=0;t<1800;t++){
    if(!page&&pi<path.length&&(mode!=='announced'||t>0)){
      const q=path[pi],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy),actual=mode.startsWith('actual')||mode==='announced',k=Math.min(1,(actual?150:100)/30/(d||1))*(actual?b.ownerStride:1);
      if(d<.01)pi++;else {const moved=actual?nav.move(p,dx*k,dy*k):{x:p.x+dx*k,y:p.y+dy*k};p={...moved,yaw:Math.atan2(dx,-dy)};if(Math.hypot(q.x-p.x,q.y-p.y)<.01)pi++;}
    }
    const owner={...p};
    b.setLivingRoom({hour,life:true,tuckIn:true,dogLife:true,dogPair:true,owner,
      ownerPath:page?route:pi<path.length?path.slice(pi):null,busy:!!seatPath&&t===15});
    const moves=new Map();globalThis.dogMove=(id,kind)=>moves.set(id,kind);
    const start=performance.now();b.update(1/30);const ms=performance.now()-start;brainMs+=ms;maxMs=Math.max(maxMs,ms);
    // index.html ticks dogs before FPV. Follow fpv.js route order, including braking.
    if(page&&route.length){
      goRound(p,route,b.ownerBlock,nav.free);
      const plan=steerRoute(p,route,{yaw:p.yaw,facing,speed,maxSpeed:150,dt:1/30,nav,
        preservePath:false,stride:b.ownerStride,brakeAtEnd:true});
      facing=plan.bodyYaw;speed=plan.speed;
      p={...consumeRoute(p,route,plan.distance*(plan.strideHandled?1:b.ownerStride)),yaw:plan.yaw};
      if(!route.length)pi=path.length;
    }
    for(const [i,d] of b.poses.entries()){
      const delta=Math.hypot(d.x-prev[i].x,d.y-prev[i].y);if(t>0&&delta>step){step=delta;stepEvent={t,id:d.id,from:prev[i].sofa,to:d.sofa,state:d.state,source:moves.get(d.id)};}
      if(prev[i].sofa==='sleep'){
        if(delta>.01)sleepingMoved++;
        if(d.sofa==='sleep'&&delta>.01)sleepDrift++;
        if(d.sofa!=='sleep'){woken++;if(hour>=21||hour<6)nightWoken++;}
      }
      if(d.id===seatDog&&prev[i].sofa&&!d.sofa){seatExited=true;seatMoved=Math.max(seatMoved,delta);}
      const gap=Math.hypot(d.x-p.x,d.y-p.y);
      if(gap>=20){seen.delete(d.id);initial.delete(d.id);}
      min=Math.min(min,gap);
      if(gap<20&&!seen.has(d.id)){
        seen.add(d.id);
        const ownerDelta=Math.hypot(p.x-old.x,p.y-old.y);
        const priorGap=Math.hypot(prev[i].x-p.x,prev[i].y-p.y);
        const cause=delta<.001||gap>=priorGap-.001?'owner':moves.get(d.id)||'other';
        causes[cause]=(causes[cause]||0)+1;
        events.push({t,id:d.id,cause,pose:[prev[i].sofa,d.sofa,prev[i].state,d.state],gap:+gap.toFixed(2),ownerDelta:+ownerDelta.toFixed(2),delta:+delta.toFixed(2)});
      }
    }
    prev=b.poses.map(d=>({...d}));old={...p};
  }
  return {seed,mode,initialNear,completed:pi>=path.length,progress:pi,targets:path?.length||0,initialLeft:initial.size,seatState,seatTargeted,seatExited,seatMoved,seatReplanned,seatWaited,seatPhases:[...seatPhases],seatLeaving,seatChecked,causes,events,min:+min.toFixed(2),step:+step.toFixed(3),
    brainMs:+brainMs.toFixed(2),maxMs:+maxMs.toFixed(2),sleepingMoved,sleepDrift,woken,nightWoken,stepEvent};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const start=Number(process.argv[2]||0),end=Number(process.argv[3]||320),mode=process.argv[4]||'walk';
  if(mode==='motion'){
    const {loadSculpts}=await import('./dog_descent_probe.mjs');
    const sculpts=await loadSculpts();
    for(let seed=start;seed<end;seed++)console.log(JSON.stringify({seed,...await motionWalk(seed,sculpts)}));
  }else{
  let moving=0,valid=0,validClose=0,validMin=Infinity,close=0,any=0,first=0,causes={},events=[],brainMs=0,maxStep=0,incomplete=0,initialLeft=0;
  for(let i=start;i<end;i++){
    const r=trial(i,mode);
    if(r.targets)moving++;
    if(r.targets&&!r.initialNear){
      valid++;if(r.events.length)validClose++;
      validMin=Math.min(validMin,r.min);
    }
    if(!r.completed)incomplete++;initialLeft+=r.initialLeft;
    if(r.events.some(e=>e.cause!=='owner'))close++;
    if(r.events.length)any++;if(r.events.some(e=>!e.t))first++;
    for(const [k,v] of Object.entries(r.causes))causes[k]=(causes[k]||0)+v;
    if(r.events.length)events.push({seed:i,events:r.events});
    brainMs+=r.brainMs;maxStep=Math.max(maxStep,r.step);
  }
  console.log(JSON.stringify({runs:end-start,mode,moving,valid,validClose,validMin,close,any,first,incomplete,initialLeft,causes,brainMs,maxStep,events}));
}

}

// Measure the rig in a real walking scene at 60 Hz, excluding airborne frames.
export async function motionWalk(seed,sculpts=null){
  const {makeDogRig}=await import(new URL('dog_rig.js',root));
  const items=applyKitchenPhoto(M.furniture.map(f=>({...f,visible:true}))),nav=createNav(M,()=>items);
  const dogs=items.filter(f=>f.category==='dog'),b=makeDogBrain(M,items,{seed,storage:null});
  const rigs=dogs.map(d=>makeDogRig(T,d)),v=new T.Vector3(),last=[];
  const feet=sculpts&&rigs.map(({root},i)=>{
    root.userData.mountSculpt(sculpts[i?'sara':'maji']);
    return ['front-near','front-far','rear-near','rear-far'].map(name=>{
      const mesh=root.getObjectByName('sculpt-'+name+'-hip').children[0];
      const a=mesh.geometry.attributes.position;
      let low=Infinity;
      for(let j=0;j<a.count;j++)low=Math.min(low,a.getY(j));
      const ids=[];
      for(let j=0;j<a.count;j++)if(a.getY(j)<low+1.2)ids.push(j);
      return ()=>{const p=new T.Vector3(),buf=mesh.geometry.attributes.position;
        for(const j of ids)p.add(v.fromBufferAttribute(buf,j));
        return p.divideScalar(ids.length).applyMatrix4(mesh.matrixWorld)};
    })
  });
  const points=[{x:600,y:420},{x:680,y:480},{x:480,y:510},{x:560,y:550}].filter(p=>nav.free(p.x,p.y));
  let owner={...points[seed%points.length],yaw:0},target=0,paw=0,body=0,peak=null,transition=0,transitionPeak=null;
  b.setLivingRoom({hour:10});
  for(let n=0;n<180;n++)b.update(1/60);
  for(let n=0;n<900;n++){
    const p=points[target%points.length],dx=p.x-owner.x,dy=p.y-owner.y,d=Math.hypot(dx,dy),k=Math.min(1,100/60/(d||1));
    owner={x:owner.x+dx*k,y:owner.y+dy*k,yaw:Math.atan2(dx,-dy)};
    if(k===1)target++;
    b.setLivingRoom({hour:10,life:true,owner,ownerPath:[p]});
    for(const [i,pose] of b.update(1/60).entries()){
      const {root,update}=rigs[i];
      root.position.set(pose.x,pose.elevation||0,pose.y);
      root.userData.airborne=!!pose.airborne;update(1/60,pose);root.updateMatrixWorld(true);
      const pads=feet?feet[i].map(get=>get()):['front-near','front-far','rear-near','rear-far'].map((name,j)=>
        new T.Vector3(dogs[i].w*(j<2?.045:-.023),-dogs[i].h*.401,0)
          .applyMatrix4(root.getObjectByName(name+'-hip').matrixWorld));
      const centre=v.set(0,dogs[i].h*.52,0).applyMatrix4(root.getObjectByName('body').matrixWorld).clone();
      if(last[i]&&!pose.airborne&&!last[i].airborne){
        pads.forEach((p,j)=>{const step=p.distanceTo(last[i].pads[j]);
          if(!['walk','stand','idle'].includes(pose.state)||!['walk','stand','idle'].includes(last[i].state)){if(step>transition){transition=step;transitionPeak=[n,i,j,last[i].state,pose.state,pose.speed];}return;}
          if(step>paw){paw=step;peak=[n,i,j,pose.sofa,pose.state,last[i].state,pose.speed,pose.heading,last[i].heading,pose.x,pose.y];}});
        body=Math.max(body,centre.distanceTo(last[i].centre));
      }
      last[i]={pads,centre,airborne:pose.airborne,state:pose.state,heading:pose.heading};
    }
  }
  return {paw,body,peak,transition,transitionPeak,owner};
}
