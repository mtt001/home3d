// Run in the home page with the live scene handle supplied by the audit harness.
import {runHomeJumps} from '../tools/home_jumps.mjs';

export async function checkBedroomTV(D) {
  let sent=false,walking=0,arrived=false,peak=0,turn=0,wrist=0;
  await runHomeJumps(D,{commands:['整理床鋪','看電視'],frames:2600,
    onFrame:({cur,next,d,a,h})=>{
      if(!sent&&cur.activity==='bed'&&cur.t>2){sent=true;next();return;}
      if(!sent)return;
      if(D.fpv.walkPath)walking++;
      peak=Math.max(peak,d);turn=Math.max(turn,a);wrist=Math.max(wrist,h);
      if(cur.activity==='tv'&&cur.t>1)arrived=true;
    },stop:()=>arrived});
  const result={sent,walking,arrived,peak,turn,wrist};
  if(!arrived||walking<50||peak>8||wrist>15)
    throw Error('Bedroom to TV: '+JSON.stringify(result));
  return result;
}

export async function checkRoomTV(D,first,scene) {
  let sent=false,walking=0,arrived=false,tvFrames=0,body=0,turn=0,wrist=0;
  await runHomeJumps(D,{commands:[first,'看電視'],frames:3000,onFrame:({cur,next,d,a,h})=>{
    if(!sent&&cur.activity===scene&&cur.t>2){sent=true;next();return;}
    if(!sent)return;
    if(D.fpv.walkPath)walking++;
    body=Math.max(body,d);turn=Math.max(turn,a);wrist=Math.max(wrist,h);
    tvFrames=cur.activity==='tv'?tvFrames+1:0;
    if(tvFrames>=60)arrived=true;
  },stop:()=>arrived});
  const result={first,sent,walking,arrived,body,turn,wrist};
  if(!arrived||walking<50||body>8||turn>6||wrist>15)
    throw Error('Room to TV: '+JSON.stringify(result));
  return result;
}
