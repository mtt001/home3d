import {runHomeJumps} from '../tools/home_jumps.mjs';

export async function checkWindow(D){
  const update=D.fpv.update;let stage=0,peak=0,turn=0,wrist=0,hip=0,prev=null,walk=0;
  D.fpv.update=function(dt){globalThis.__windowLean?.tick(dt);return update.call(this,dt);};
  try{
    await runHomeJumps(D,{commands:[],frames:2400,onFrame:({i,cur,d,a,h,send})=>{
      if(i===60)send('開窗');
      if(stage===0&&globalThis.__windowLean?.phase==='look'){send('關窗');stage=1;}
      if(i>60){peak=Math.max(peak,d);wrist=Math.max(wrist,h);hip=Math.max(hip,a);const y=D.fpv.drawnHeading;
        if(prev?.yaw!=null)turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(y-prev.yaw),Math.cos(y-prev.yaw)))*1);if(D.fpv.walkPath||Math.hypot(cur.body.x-(prev?.x??cur.body.x),cur.body.z-(prev?.z??cur.body.z))>.1)walk++;}
      prev={x:cur.body.x,z:cur.body.z,yaw:D.fpv.drawnHeading};
      if(stage===1&&!globalThis.__windowLean?.busy)stage=2;
    },stop:()=>stage===2});
  }finally{D.fpv.update=update;}
  turn*=180/Math.PI;
  const result={stage,peak,turn,wrist,hip,walk};
  if(stage!==2||peak>8||turn>6||hip>6||wrist>15||walk<30)throw Error('Window '+JSON.stringify(result));
  return result;
}
