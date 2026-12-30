import test from 'node:test';
import {appendFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import * as E from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)||!process.env.EXFINE_OUT;
const sets={fitness:E.FITNESS,warmup:E.WARMUP,jog:[{id:'jog',repTime:2/3,reps:3}],
  cool:[{id:'easeMarch',repTime:2/3,reps:450}],stretch:E.STRETCH,mobility:E.MOBILITY,
  baduanjin:E.BADUANJIN,dynamic:E.DYNAMIC,taichi:E.TAICHI,yoga:E.YOGA,
  ...Object.fromEntries(Object.entries(E.AREAS).map(([k,v])=>['area-'+k,v.moves]))};
const names=['palml','palmr','lowerarml','lowerarmr','lowerlegl','lowerlegr','head'];
const clamp=x=>Math.max(0,Math.min(1,x));
function segmentDistance(a,b,c,d) {
  // Closest points on two finite line segments.
  const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c);
  const aa=u.dot(u),bb=u.dot(v),cc=v.dot(v),dd=u.dot(w),ee=v.dot(w),den=aa*cc-bb*bb;
  let s=den>1e-9?clamp((bb*ee-cc*dd)/den):0;
  let t=cc>1e-9?clamp((bb*s+ee)/cc):0;
  s=aa>1e-9?clamp((bb*t-dd)/aa):0;
  return w.addScaledVector(u,s).addScaledVector(v,-t).length();
}

test('exercise world motion probe',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const nodes=Object.fromEntries([...names,'hips','neck'].map(n=>[n,bone(n)]));
  for(const n of [...names,'hips','neck']) if(!nodes[n]) throw Error('Missing bone '+n);
  const out=process.env.EXFINE_OUT;
  const wanted=process.env.EXFINE_SET?.split(',');
  const fpsList=(process.env.EXFINE_FPS||'30,60').split(',').map(Number);
  const mode=process.env.EXFINE_MODE||'sweep';
  const p=Object.fromEntries(Object.keys(nodes).map(n=>[n,new T.Vector3()]));
  const prev=Object.fromEntries(names.map(n=>[n,new T.Vector3()]));
  const show=(s,dt)=>{
    avatar.update({x:0,z:0,yaw:0,visible:true,dt,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    for(const n of Object.keys(nodes)) nodes[n].getWorldPosition(p[n]);
  };
  for(const fps of fpsList) for(const [set, moves] of Object.entries(sets)){
    if(wanted&&!wanted.includes(set))continue;
    for(let index=0;index<moves.length;index++){
      const move=moves[index], next=moves[(index+1)%moves.length];
      if(process.env.EXFINE_MOVE&&!process.env.EXFINE_MOVE.split(',').includes(move.id))continue;
      if(mode==='stretch5'&&!['stretch','mobility','area-stretch'].includes(set))continue;
      if(mode==='heel'&&move.id!=='heelDig')continue;
      const fractions=mode==='stretch5'?Array.from({length:19},(_,i)=>(i+1)/20):[.25,.5,.75];
      const rows=[];
      const cycle=move.repTime?Math.min(move.repTime*2,E.moveLength(move)):move.seconds;
      for(const fraction of [null,...fractions]){
        const ex=E.createExercise({routine:set==='cool'?moves:E.FITNESS,coached:true});
        // Start on this move via the same public controls used by FPV.
        ex.start();
        const program=set.startsWith('area-')?(set==='area-stretch'?'stretch-area-set':set.slice(5)+'-set'):set+'-set';
        if(set!=='fitness'&&set!=='cool'&&!ex.goTo(program)) throw Error('Cannot select '+program);
        if(index&&!ex.goTo(move.id)) throw Error('Cannot select '+move.id);
        // Settle the rig's fade before beginning the measured start.
        avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
        for(let i=0;i<fps;i++)show(null,1/fps);
        let phase='start',previous=false,frame=0,local=0,switched=false,stopped=false,oldHands=null;
        const peaks={},clear={head:null,trunk:null};
        const limit=Math.ceil((cycle*1.5+30)*fps);
        for(;frame<limit;frame++){
          const wasStopped=stopped, wasSwitched=switched;
          const s=ex.update(1/fps);
          if(!stopped&&!switched&&!s.preparing&&s.move===move.id){
            local=s.seconds;
            if(fraction!==null&&local>=cycle*fraction-1e-8){ex.stop();stopped=true;phase='stop';}
            else if(fraction===null&&local>=cycle-1.5/fps){ex.goTo(next.id);switched=true;phase='change';}
            else phase='cycle';
          }
          if(stopped)phase='stop';
          if(switched)phase='change';
          show(s,1/fps);
          if(previous){
            // Commands apply on the next update, after this rendered pose.
            const key=(stopped&&!wasStopped)||(switched&&!wasSwitched)?'cycle':phase;
            peaks[key]??=Object.fromEntries(names.map(n=>[n,{speed:0}]));
            for(const n of names){
              const speed=p[n].distanceTo(prev[n])*fps;
              if(speed>peaks[key][n].speed)peaks[key][n]={speed,time:frame/fps,moveTime:s.seconds,frame,
                ...(process.env.EXFINE_TRACE?{before:prev[n].toArray(),after:p[n].toArray(),oldHands,
                  hands:s.pose.hands.map(h=>({...h})),body:[s.pose.pu,s.pose.pf,s.pose.trunk]}:{})};
            }
          }
          if(mode==='stretch5'||mode==='heel'){
            for(const side of ['l','r']){
              const a=p['lowerarm'+side],b=p['palm'+side];
              const head=segmentDistance(a,b,p.head,p.head);
              const trunk=segmentDistance(a,b,p.hips,p.neck);
              for(const [k,d] of [['head',head],['trunk',trunk]])
                if(!clear[k]||d<clear[k].distance)clear[k]={distance:d,time:frame/fps,side};
            }
          }
          for(const n of names)prev[n].copy(p[n]);
          oldHands=process.env.EXFINE_TRACE?s.pose.hands.map(h=>({...h})):null;
          previous=true;
          if(stopped&&!s.active)break;
          if(switched&&!s.preparing&&s.move===next.id&&s.seconds>.1)break;
        }
        if(frame===limit)throw Error('Probe timed out '+set+' '+move.id+' '+fraction);
        rows.push({fraction,peaks,clear});
      }
      appendFileSync(out,JSON.stringify({set,move:move.id,next:next.id,fps,mode,cycle,rows})+'\n');
    }
  }
});
