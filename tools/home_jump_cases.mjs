import {activities} from '../docs/activity_panel.js';

// Open-ended scenes and long repeating kitchen/garden jobs use one observed
// interval, followed by the normal release. Other jobs run to completion.
const rounds={tv:12,pad:12,read:12,sleep:12,cook:42,fridge:14,balcony:20,
  drink:18,phone:30,music:90};
export const singles=activities.map(a=>{
  const spec={commands:[a.text||a.zh],firstScenes:a.scenes||[],frames:15000};
  if(rounds[a.key]!=null)spec.stopSeconds=rounds[a.key];
  if(a.key==='workout')Object.assign(spec,{stopFrame:900,settleFrames:360,frames:1500});
  if(a.key==='crouch')Object.assign(spec,{stopFrame:240,endAction:'crouch',frames:500});
  return {name:a.key,...spec};
});
export const pairs=[
  ['看電視','澆花',['tv'],['balcony'],20],
  ['洗碗','抱瑪吉',['wash'],[],null],
  ['吃飯','看電視',['eat'],['tv'],12],
  ['伏地挺身','過來',[],[],null],
  ['睡覺','起床',['sleep'],['wake'],12],
  ['聽音樂','餵狗',['music'],['bowls','feed'],38.6],
  ['刷牙','看電視',['brush'],['tv'],12],
  ['掃地','看書',['tidy','vacuum'],['read'],12]
].map(([a,b,firstScenes,secondScenes,triggerSeconds])=>({
  name:a+'→'+b,commands:[a,b],firstScenes,secondScenes,triggerSeconds:triggerSeconds??2,
  stopSeconds:b==='澆花'?20:['看電視','看書'].includes(b)?12:undefined,
  maxAfterFrames:b==='餵狗'?3100:undefined,frames:15000
}));
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)
  for(const c of [...singles,...pairs])console.log(JSON.stringify(c));
