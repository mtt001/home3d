import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
const model=()=>JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
function run(lead){
  const m=model(),dogs=m.furniture.filter(f=>f.category==='dog');
  if(lead===2){
    Object.assign(dogs[0],{x:750,y:400,angle:0});
    Object.assign(dogs[1],{x:800,y:550,angle:0});
  }else{
    Object.assign(dogs[lead],{x:770,y:200,angle:0});
    Object.assign(dogs[1-lead],{x:800,y:550,angle:0});
  }
  const b=makeDogBrain(m,m.furniture);
  for(const p of b.poses)b.playHold(p.id,0,'stand');
  b.playEnd();
  const owner=lead===2?{x:810,y:180,yaw:-Math.PI/2,id:'tv',itemId:'客廳-2'}:{x:715,y:285,yaw:0};
  b.setLivingRoom({life:true,needs:true,hour:12,owner,ownerActivity:lead===2?owner:null});
  if(lead!==2){b.playHold(dogs[lead].id,0,'sit');b.setSocialScene(owner,dogs[lead].id);}
  const rows=[];
  for(let s=0;s<=30;s++){
    if(s===12&&lead!==2){b.setSocialScene(null,'');b.playEnd();}
    if(s)for(let k=0;k<10;k++)b.update(.1);
    rows.push(b.poses.map(p=>`${Math.round(p.x)},${Math.round(p.y)} ${p.state}`));
  }
  return rows;
}
const traces=[run(0),run(1),run(2)];
console.log('| s | 瑪吉 called · 瑪吉 | 莎拉 | 莎拉 called · 瑪吉 | 莎拉 | TV · 瑪吉 | 莎拉 |');
console.log('|---:|---|---|---|---|---|---|');
for(let s=0;s<=30;s++)console.log('| '+s+' | '+traces.flatMap(t=>t[s]).join(' | ')+' |');
