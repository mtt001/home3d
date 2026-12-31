// Seeded owner/dog clearance at the page's 30 Hz setLivingRoom boundary.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {createWater} from '../docs/dog_water.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
import {createNav} from '../docs/fpv_nav.js';
const brainURL=new URL('../docs/dog_brain.js',import.meta.url);
// Instrument only the measured moves, leaving production code unchanged.
let source=readFileSync(brainURL,'utf8').replace(/from (['"])(\.\/[^'"]+)\1/g,(_,q,p)=>'from '+q+new URL(p,brainURL).href+q);
for(const [needle,label] of [
  ['a.item.x+=Math.cos(d.h)*step','yieldStep'],
  ['a.item.x=p.x;a.item.y=p.y;return true','sidestep'],
  ['a.item.x+=dx*Math.min(1,step/d)','guide'],
  ['a.item.x += (p.x - a.item.x) * step / d','route'],
  ['a.item.x=a.visit.from.x;a.item.y=a.visit.from.y','seat'],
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
const {makeDogBrain}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function trial(seed,mode='water'){
  const saved=Math.random;Math.random=random(seed^0x9e3779b9);
  try{return run(seed,mode);}finally{Math.random=saved;delete globalThis.dogMove;}
}
function run(seed,mode){
  const r=random(seed),hour=seed%5===0?23:10;
  const items=applyKitchenPhoto(M.furniture.map(f=>({...f,visible:true})));
  const nav=createNav(M,()=>items),dogs=items.filter(f=>f.category==='dog');
  const starts=[{x:600,y:420},{x:680,y:480},{x:480,y:510},{x:560,y:550},{x:640,y:460}].filter(q=>nav.free(q.x,q.y));
  let p={...starts[seed%starts.length],yaw:r()*Math.PI*2},actor=null;
  const b=makeDogBrain(M,items,{seed,storage:null});b.setLivingRoom({hour});
  // Sample resting and walking states, including natural sleep at night.
  for(let t=0,n=Math.floor(r()*100);t<n;t++)b.update(.1);
  // Put him near a real, already animated dog. Never teleport a dog or
  // change its sleep/seat state after the brain has initialized.
  const anchor=(mode==='cross'&&dogs.find((d,i)=>b.poses[i].sofa==='sleep'))||dogs[seed%dogs.length];
  for(let j=0;j<64;j++){
    const angle=r()*Math.PI*2,rad=seed%4===0?16+r()*12:seed%4===1?25+r()*30:45+r()*90;
    const q={x:anchor.x+Math.cos(angle)*rad,y:anchor.y+Math.sin(angle)*rad};
    if(nav.free(q.x,q.y)){p={...q,yaw:r()*Math.PI*2};break;}
  }
  const fpv={active:true,get playOwner(){return {...p};},get playGesture(){return actor?.gesture;},
    setPlayActor(a){actor=a;},syncOwner(q){p={...q};},endOwnerSync(){},releaseOwner(){}};
  let sent=false;
  if(mode==='cross'){
    const other=dogs.find(d=>d!==anchor),target=other&&{x:2*p.x-other.x,y:2*p.y-other.y};
    if(target&&nav.free(target.x,target.y)&&b.poses[dogs.indexOf(other)].sofa!=='sleep')
      sent=b.playMove(other.id,target,110);
  }
  const w=mode!=='walk'?createWater({T,scene:new T.Group(),fpv,brain:()=>b,cx:0,cy:0,M,items:()=>items,hour:()=>hour}):null;
  const ticket={state:'running',progress(){},done(){this.state='done';},fail(detail){this.state='fail';this.detail=detail;},cancel(){this.state='cancel';}};
  w?.start(ticket);
  const path=mode==='walk'?[]:null;
  if(path){
    let from=p;
    for(let j=0;j<12&&path.length<4;j++){
      const q=starts[Math.floor(r()*starts.length)],end=nav.move(from,q.x-from.x,q.y-from.y);
      if(Math.hypot(end.x-q.x,end.y-q.y)<.01&&Math.hypot(q.x-from.x,q.y-from.y)>50){path.push(q);from=q;}
    }
  }
  let pi=0,old={...p},prev=b.poses.map(d=>({...d})),min=Infinity,step=0,brainMs=0,maxMs=0,wait=0,maxWait=0,held=new Map(),maxHold=0;
  const causes={},events=[],seen=new Set(dogs.filter(d=>Math.hypot(d.x-p.x,d.y-p.y)<20).map(d=>d.id));
  let sleepingMoved=0,sleepDrift=0,woken=0,nightWoken=0,drank=false,drinks=0,blocked=0,lastStep='',lastState='',stepEvent=null;
  for(let t=0;t<(w?5400:1800)&&ticket.state==='running';t++){
    if(path&&pi<path.length){
      const q=path[pi],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy),k=Math.min(1,100/30/(d||1));
      if(d<.01)pi++;else {p={x:p.x+dx*k,y:p.y+dy*k,yaw:Math.atan2(dx,-dy)};if(k===1)pi++;}
    }
    const owner=fpv.playOwner;
    b.setLivingRoom({hour,life:true,tuckIn:true,dogLife:true,dogPair:true,owner,
      ownerPath:path?(pi<path.length?[...path.slice(pi)]:null):w?.way?.path||null,waterStops:w?.way?.stops,busy:false});
    const moves=new Map();globalThis.dogMove=(id,kind)=>moves.set(id,kind);
    const start=performance.now();b.update(1/30);const ms=performance.now()-start;brainMs+=ms;maxMs=Math.max(maxMs,ms);
    w?.tick(1/30);
    const sid=w?.stepId||'walk';
    if(sid==='drink'&&lastStep!=='drink')drinks++;
    if(ticket.state==='fail'&&lastState!=='fail'&&ticket.detail==='狗狗擋住了路')blocked++;
    for(const [i,d] of b.poses.entries()){
      const delta=Math.hypot(d.x-prev[i].x,d.y-prev[i].y);if(t>0&&delta>step){step=delta;stepEvent={t,id:d.id,from:prev[i].sofa,to:d.sofa,state:d.state,source:moves.get(d.id)};}
      if(prev[i].sofa==='sleep'){
        if(delta>.01)sleepingMoved++;
        if(d.sofa==='sleep'&&delta>.01)sleepDrift++;
        if(d.sofa!=='sleep'){woken++;if(hour>=21||hour<6)nightWoken++;}
      }
      if(sid==='drink'&&d.id===w.dog&&d.state==='eat')drank=true;
      const gap=Math.hypot(d.x-p.x,d.y-p.y);
      if(gap>=20)seen.delete(d.id);
      if(sid!=='drink'){
        min=Math.min(min,gap);
        if(gap<20&&!seen.has(d.id)){
          seen.add(d.id);
          const ownerDelta=Math.hypot(p.x-old.x,p.y-old.y);
          const priorGap=Math.hypot(prev[i].x-p.x,prev[i].y-p.y);
          const cause=delta<.001||gap>=priorGap-.001?'owner':moves.get(d.id)||'other';
          causes[cause]=(causes[cause]||0)+1;
          events.push({t,id:d.id,cause,gap:+gap.toFixed(2),ownerDelta:+ownerDelta.toFixed(2),delta:+delta.toFixed(2),sid});
        }
      }
      if(b.isPlaying(d.id)&&delta<.01&&!d.playArrived){const n=(held.get(d.id)||0)+1/30;held.set(d.id,n);maxHold=Math.max(maxHold,n);}else held.delete(d.id);
    }
    const stopped=actor&&!actor.walking&&['toBowl','toSink','toFloor'].includes(sid);
    if(stopped){wait+=1/30;maxWait=Math.max(maxWait,wait);}else wait=0;
    prev=b.poses.map(d=>({...d}));old={...p};lastStep=sid;lastState=ticket.state;
  }
  return {seed,mode,sent,state:ticket.state,detail:ticket.detail,causes,events,min:+min.toFixed(2),step:+step.toFixed(3),
    brainMs:+brainMs.toFixed(2),maxMs:+maxMs.toFixed(2),wait:+maxWait.toFixed(2),hold:+maxHold.toFixed(2),drinks,actualDrinks:Number(drank),blocked,sleepingMoved,sleepDrift,woken,nightWoken,stepEvent};
}
if(process.argv[2]==='--cross'){
  for(let i=0;i<+(process.argv[3]||320);i++)console.log(JSON.stringify(trial(i,'cross')));
}else if(process.argv[2]==='--part'){
  for(let i=+process.argv[3];i<+process.argv[4];i++)for(const mode of ['water','walk'])console.log(JSON.stringify(trial(i,mode)));
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const n=+(process.argv[2]||320),results=[];
  await Promise.all([0,1].map(k=>new Promise((resolve,reject)=>{
    const c=spawn(process.execPath,[process.argv[1],'--part',String(Math.floor(n*k/2)),String(Math.floor(n*(k+1)/2))]);
    let buf='';c.stdout.on('data',s=>buf+=s);c.stderr.pipe(process.stderr);
    c.on('exit',code=>{if(code)reject(Error('probe exit '+code));else{results.push(...buf.trim().split('\n').filter(Boolean).map(JSON.parse));resolve();}});
  })));
  for(const mode of ['water','walk']){
    const rows=results.filter(x=>x.mode===mode),sum=k=>rows.reduce((s,x)=>s+x[k],0),causes={};
    for(const x of rows)for(const [k,v] of Object.entries(x.causes))causes[k]=(causes[k]||0)+v;
    console.log(JSON.stringify({mode,runs:rows.length,closeRuns:rows.filter(x=>x.events.some(e=>e.cause!=='owner')).length,
      causes,failures:rows.filter(x=>x.state==='fail').map(x=>({seed:x.seed,detail:x.detail})),blocked:sum('blocked'),drinks:sum('drinks'),sleepingMoved:sum('sleepingMoved'),
      maxStep:Math.max(...rows.map(x=>x.step)),stepExample:rows.reduce((a,b)=>a.step>b.step?a:b).stepEvent,woken:sum('woken'),sleepDrift:sum('sleepDrift'),nightWoken:sum('nightWoken'),actualDrinks:sum('actualDrinks'),maxHold:Math.max(...rows.map(x=>x.hold)),maxWait:Math.max(...rows.map(x=>x.wait)),
      brainMs:sum('brainMs'),events:rows.filter(x=>x.events.length).map(x=>({seed:x.seed,events:x.events}))},null,2));
  }
}
