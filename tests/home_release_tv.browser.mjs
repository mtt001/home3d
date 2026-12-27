import {runHomeJumps} from '../tools/home_jumps.mjs';

export async function checkTVExit(D){
  let stage=0,labels=[],stood=false;
  const button=()=>document.querySelector('.quick [data-action="tv"]');
  await runHomeJumps(D,{commands:['看電視'],frames:2600,onFrame:({cur,i,send})=>{
    if(stage===0&&cur.activity==='tv'&&cur.t>2){
      labels.push([button()?.title,button()?.getAttribute('aria-pressed')]);button()?.click();stage=1;
    }else if(stage===1&&!D.fpv.seated&&i>100){send('看電視');stage=2;}
    else if(stage===2&&cur.activity==='tv'&&cur.t>2){send('站起來');stage=3;}
    else if(stage===3&&!D.fpv.seated)stood=true;
  },stop:()=>stood});
  const result={labels,stood,stage};
  if(!stood||!labels[0]?.[0]?.startsWith('退出電視')||labels[0]?.[1]!=='true')throw Error('TV exit '+JSON.stringify(result));
  return result;
}
