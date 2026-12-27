import {runHomeJumps} from '../tools/home_jumps.mjs';

export async function checkSquatCarry(D) {
  let sent=false,face=false,done=false,prev=null,prevYaw=0,root=0,hip=0,wrist=0;
  await runHomeJumps(D,{commands:['蹲下','抱莎拉'],frames:2200,onFrame:({i,cur,a,h,next})=>{
    if(i===120){sent=true;next();}
    const yaw=D.fpv.avatarRoot.rotation.y;
    if(sent&&(cur.phase==='face'||prev==='face')){
      face=true;
      root=Math.max(root,Math.abs(Math.atan2(Math.sin(yaw-prevYaw),Math.cos(yaw-prevYaw)))*180/Math.PI);
      hip=Math.max(hip,a);wrist=Math.max(wrist,h);
    }
    if(cur.phase==='kneel')done=true;
    prev=cur.phase;prevYaw=yaw;
  },stop:()=>done});
  const result={sent,face,done,root,hip,wrist};
  if(!done||!face||root>2.2||hip>6||wrist>15)
    throw Error('Squat to carry: '+JSON.stringify(result));
  return result;
}

export async function checkWashCarry(D) {
  let sent=false,kneel=false,previous=null,root=0,hip=0,wrist=0;
  await runHomeJumps(D,{commands:['洗碗','抱瑪吉'],frames:2600,onFrame:({cur,next,a,h})=>{
    if(!sent&&cur.activity==='wash'&&cur.t>=7){sent=true;next();}
    const yaw=D.fpv.avatarRoot.rotation.y;
    if(sent&&previous!==null){
      root=Math.max(root,Math.abs(Math.atan2(Math.sin(yaw-previous),Math.cos(yaw-previous)))*180/Math.PI);
      hip=Math.max(hip,a);wrist=Math.max(wrist,h);
    }
    previous=yaw;if(cur.phase==='kneel')kneel=true;
  },stop:()=>kneel});
  const result={sent,kneel,root,hip,wrist};
  if(!sent||!kneel||root>6||hip>6||wrist>15)throw Error('Wash to carry: '+JSON.stringify(result));
  return result;
}
