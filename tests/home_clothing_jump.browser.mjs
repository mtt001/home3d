import {runHomeJumps} from '../tools/home_jumps.mjs';

export async function checkLastGarment(D) {
  let n=0,wrist=0,body=0,turn=0;
  await runHomeJumps(D,{commands:['收衣服'],frames:2200,onFrame:({cur,prev,d,a,h})=>{
    if(cur.activity==='takein'&&cur.t>=11.9&&cur.t<=12.2){
      n++;wrist=Math.max(wrist,h);body=Math.max(body,d);turn=Math.max(turn,a);
    }
  },stop:({cur})=>cur.activity==='takein'&&cur.t>12.3});
  const result={n,wrist,body,turn};
  if(n<10||wrist>15||body>8||turn>6)throw Error('Last garment: '+JSON.stringify(result));
  return result;
}
