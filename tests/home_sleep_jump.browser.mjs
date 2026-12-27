import {runHomeJumps} from '../tools/home_jumps.mjs';

export async function checkSleepExit(D) {
  let stopAt=-1,turn=0,body=0,wrist=0;
  await runHomeJumps(D,{commands:['睡覺'],frames:2500,onFrame:({i,cur,d,a,h})=>{
    if(stopAt<0&&cur.activity==='sleep'&&cur.t>=12){stopAt=i;D.fpv.stopOwner();}
    if(stopAt>=0&&i>stopAt){
      turn=Math.max(turn,a);body=Math.max(body,d);wrist=Math.max(wrist,h);
    }
  },stop:({i})=>stopAt>=0&&i>=stopAt+150});
  const result={stopAt,turn,body,wrist};
  if(stopAt<0||turn>6||body>8||wrist>15)throw Error('Sleep exit: '+JSON.stringify(result));
  return result;
}
