import {runHomeJumps} from '../tools/home_jumps.mjs';
import {drawnFeet} from '../tools/home_jump_fixture.mjs';

export async function checkPickup(D,commands=['蹲下','抱莎拉']){
  let sent=false,held=false,face=false,firstBend=null,air=0,allAir=0,airPhase='',prev=0,turn=0,feet,gap=Infinity,hip=0,wrist=0,body=0;
  await runHomeJumps(D,{commands,frames:3200,onFrame:({cur,next,a,h,d})=>{
    feet??=drawnFeet(D.THREE,{root:D.fpv.avatarRoot},[cur.bones.footl,cur.bones.footr]);
    if(!sent&&cur.phase==='idle'&&prev++>=120){sent=true;next();}
    if(sent){hip=Math.max(hip,a);wrist=Math.max(wrist,h);body=Math.max(body,d);}
    if(cur.phase==='face')face=true;
    if(face&&!held){
      const h=feet();const low=Math.min(...h);if(low>allAir){allAir=low;airPhase=cur.phase;}
      if(cur.phase==='face')air=Math.max(air,low);
      const y=D.fpv.drawnHeading;
      if(cur.bend>.05&&firstBend===null){
        firstBend=y;
        const target=D.fpv.playOwner?.yaw;
        gap=Math.abs(Math.atan2(Math.sin(target-y),Math.cos(target-y)))*180/Math.PI;
      }
      if(firstBend!==null)turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(y-firstBend),Math.cos(y-firstBend)))*180/Math.PI);
    }
    if(cur.phase==='held')held=true;
  },stop:()=>held});
  const result={sent,face,held,air,allAir,airPhase,turn,gap,hip,wrist,body};
  if(!held||!face||allAir>.5||turn>5||!Number.isFinite(gap)||gap>5||hip>6||wrist>15||body>8)throw Error('Pickup '+JSON.stringify(result));
  return result;
}

export const checkWashPickup=D=>checkPickup(D,['洗碗','抱瑪吉']);
