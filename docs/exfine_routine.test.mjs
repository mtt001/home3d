import test from 'node:test';
import {appendFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createExercise,FITNESS,STRETCH,MOBILITY,AREAS} from './avatar_exercise.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)||!process.env.EXFINE_ROUTINE_OUT;
const clamp=x=>Math.max(0,Math.min(1,x));
function distance(a,b,c,d){
  const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c);
  const aa=u.dot(u),bb=u.dot(v),cc=v.dot(v),dd=u.dot(w),ee=v.dot(w),den=aa*cc-bb*bb;
  let s=den>1e-9?clamp((bb*ee-cc*dd)/den):0;
  const t=cc>1e-9?clamp((bb*s+ee)/cc):0;
  s=aa>1e-9?clamp((bb*t-dd)/aa):0;
  return w.addScaledVector(u,s).addScaledVector(v,-t).length();
}
test('stop at five percent intervals of each complete stretch programme',{skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const names=['palml','palmr','lowerarml','lowerarmr','lowerlegl','lowerlegr','head','hips','neck'];
  const bones=Object.fromEntries(names.map(n=>[n,bone(n)]));
  const p=Object.fromEntries(names.map(n=>[n,new T.Vector3()]));
  const prev=Object.fromEntries(names.map(n=>[n,new T.Vector3()]));
  const show=s=>{
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/fps,exercise:s?.active?s:null});
    avatar.root.updateMatrixWorld(true);
    for(const n of names)bones[n].getWorldPosition(p[n]);
  };
  let fps;
  for(fps of [30,60])for(const [set,moves,program] of [
    ['stretch',STRETCH,'stretch-set'],['mobility',MOBILITY,'mobility-set'],
    ['area-stretch',AREAS.stretch.moves,'stretch-area-set']]){
    const offsets=new Map();let total=0;
    for(const m of moves){offsets.set(m.id,total);total+=m.seconds;}
    for(let part=1;part<20;part++){
      const ex=createExercise({routine:FITNESS,coached:true});ex.start();ex.goTo(program);
      avatar.update({x:0,z:0,yaw:0,visible:true,dt:0,snap:()=>{},time:0});
      for(let i=0;i<fps;i++)show(null);
      const peaks={},stopPeaks={},clear={head:null,trunk:null};
      let stopped=false,previous=false,frame=0;
      for(;frame<(total+60)*fps;frame++){
        const s=ex.update(1/fps);
        show(s);
        if(previous){
          for(const n of names.slice(0,7)){
            const speed=p[n].distanceTo(prev[n])*fps;
            if(!peaks[n]||speed>peaks[n].speed)peaks[n]={speed,time:frame/fps,move:s.move,moveTime:s.seconds,stopped};
            if(stopped&&(!stopPeaks[n]||speed>stopPeaks[n].speed))stopPeaks[n]={speed,time:frame/fps,move:s.move,moveTime:s.seconds};
          }
        }
        for(const side of ['l','r']){
          for(const [k,c,d] of [['head',p.head,p.head],['trunk',p.hips,p.neck]]){
            const value=distance(p['lowerarm'+side],p['palm'+side],c,d);
            if(!clear[k]||value<clear[k].distance)clear[k]={distance:value,time:frame/fps,side,move:s.move,stopped};
          }
        }
        for(const n of names)prev[n].copy(p[n]);previous=true;
        if(!stopped&&!s.preparing&&offsets.has(s.move)&&offsets.get(s.move)+s.seconds>=total*part/20-1e-8){
          ex.stop();stopped=true;
        }
        if(stopped&&!s.active)break;
      }
      if(!stopped||frame>=(total+60)*fps)throw Error('Missing stop '+set+' '+part);
      appendFileSync(process.env.EXFINE_ROUTINE_OUT,JSON.stringify({set,fps,fraction:part/20,peaks,stopPeaks,clear})+'\n');
    }
  }
});
