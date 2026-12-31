// Seeded water-act simulation without the avatar renderer.
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createWater} from '../docs/dog_water.js';
import {makeDogBrain} from '../docs/dog_brain.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
import {createNav} from '../docs/fpv_nav.js';
const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href);
const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function trial(seed){
  const saved=Math.random;
  Math.random=random(seed^0x9e3779b9);
  try{return runTrial(seed);}finally{Math.random=saved;}
}
function runTrial(seed){
  const r=random(seed),hour=seed%5===0?23:10;
  const items=applyKitchenPhoto(M.furniture.map(f=>({...f,visible:true})));
  const nav=createNav(M,()=>items);
  const dogs=items.filter(f=>f.category==='dog');
  for(const d of dogs){
    let p;do{p={x:180+r()*520,y:370+r()*220};}while(!nav.free(p.x,p.y)||dogs.some(o=>o!==d&&Math.hypot(o.x-p.x,o.y-p.y)<60));
    Object.assign(d,p,{angle:r()*Math.PI*2});
  }
  const b=makeDogBrain(M,items,{seed,storage:null});b.setLivingRoom({hour});
  let p={x:600,y:420,yaw:0},actor=null;
  // Advance independent routines to sample resting and moving states.
  for(let t=0,n=Math.floor(r()*150);t<n;t++)b.update(.1);
  const starts=[{x:600,y:420},{x:680,y:480},{x:480,y:510},{x:560,y:550},{x:640,y:460}].filter(q=>nav.free(q.x,q.y));
  p={...starts[Math.floor(r()*starts.length)],yaw:r()*Math.PI*2};
  const fpv={active:true,get playOwner(){return {...p};},get playGesture(){return actor?.gesture;},
    setPlayActor(a){actor=a;},syncOwner(q){p={...q};},endOwnerSync(){},releaseOwner(){}};
  const moves=[];
  const move=b.playMove;
  b.playMove=(id,q,...args)=>{const result=move(id,q,...args);moves.push([id,[q.x,q.y].map(Math.round),result]);return result;};
  const w=createWater({T,scene:new T.Group(),fpv,brain:()=>b,cx:0,cy:0,M,items:()=>items,hour:()=>hour});
  const ticket={state:'running',progress(){},done(){this.state='done';},fail(detail){this.state='fail';this.detail=detail;},cancel(){this.state='cancel';}};
  w.start(ticket);
  let wait=0,prev=null,events=[],maxWait=0;
  for(let t=0;t<1800&&ticket.state==='running';t++){
    b.update(.1);const old={...p};w.tick(.1);
    const stopped=actor&&!actor.walking&&['toBowl','toSink','toFloor'].includes(w.stepId);
    if(stopped){wait+=.1;maxWait=Math.max(maxWait,wait);
      const near=b.poses.filter(d=>Math.hypot(d.x-p.x,d.y-p.y)<65).map(d=>d.id+':'+d.state+':'+(b.isPlaying(d.id)?'playing':'free')).join(',');
      if(near!==prev&&near){events.push([+(t/10).toFixed(1),w.stepId,near]);prev=near;}
    }else{wait=0;prev=null;}
  }
  return {seed,hour,state:ticket.state,detail:ticket.detail,wait:+maxWait.toFixed(1),...(ticket.state!=='done'?{events:events.slice(-12),moves:moves.slice(-12)}:{})};
}
if(process.argv[2]==='--part'){
  const start=+process.argv[3],end=+process.argv[4];
  for(let i=start;i<end;i++)console.log(JSON.stringify(trial(i)));
}else if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const n=+(process.argv[2]||360);
  const results=[];
  await Promise.all(Array.from({length:3},(_,k)=>new Promise((resolve,reject)=>{
    const c=spawn(process.execPath,[process.argv[1],'--part',String(Math.floor(n*k/3)),String(Math.floor(n*(k+1)/3))]);
    let buf='';c.stdout.on('data',s=>buf+=s);c.stderr.pipe(process.stderr);
    c.on('exit',code=>{if(code)reject(Error('probe exit '+code));else{results.push(...buf.trim().split('\n').filter(Boolean).map(s=>JSON.parse(s)));resolve();}});
  })));
  results.sort((a,b)=>a.seed-b.seed);
  const waits=results.map(x=>x.wait).sort((a,b)=>a-b);
  console.log(JSON.stringify({runs:results.length,failures:results.filter(x=>x.state!=='done'),median:waits[Math.floor(waits.length/2)],worst:waits.at(-1)},null,2));
}
