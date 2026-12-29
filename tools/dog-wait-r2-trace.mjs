import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
import {createDogPlay} from '../docs/dog_play.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const names=['瑪吉','莎拉'];
function run(kind,n){
  const m=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const dogs=m.furniture.filter(f=>f.category==='dog'),lead=n%2;
  const owner=kind==='TV'?{x:810,y:180,yaw:-Math.PI/2}:{x:715,y:285,yaw:Math.PI/2};
  if(kind==='TV'){
    Object.assign(dogs[0],{x:750,y:400,angle:0});
    Object.assign(dogs[1],{x:800,y:550,angle:0});
  }else{
    Object.assign(dogs[lead],{x:owner.x+66,y:owner.y,angle:Math.PI});
    Object.assign(dogs[1-lead],{x:760+n*4,y:400+n*12,angle:0});
  }
  const b=makeDogBrain(m,m.furniture,{seed:n}),g=createDogPlay();
  for(const p of b.poses)b.playHold(p.id,0,'stand');
  b.playEnd();g.automatic=false;
  b.setLivingRoom({life:true,needs:true,hour:12,owner,
    ownerActivity:kind==='TV'?{...owner,id:'tv',itemId:'客廳-2'}:null});
  if(kind!=='TV')g.start(b,owner,kind==='stroke'?'touch':'call',()=>true,dogs[lead].id);
  let together=null,ds=null,seconds=[0,0],last=[false,false];
  for(let i=0;i<650;i++){
    b.update(.1);
    if(kind!=='TV')g.tick(.1,b,owner,true);
    const ready=b.poses.map(p=>['sit','down'].includes(p.state)&&dist(p,owner)>=60&&dist(p,owner)<=170);
    if(together===null&&ready.every(Boolean)){together=(i+1)/10;ds=b.poses.map(p=>Math.round(dist(p,owner)));last=ready.slice();continue;}
    if(together!==null)for(let k=0;k<2;k++){
      if(last[k]&&ready[k]&&(['tvSide','scratch'].includes(b.poses[k].activity)||kind!=='TV'&&['call','pet'].includes(g.phase)))seconds[k]+=.1;
      else if(!ready[k])last[k]=false;
    }
  }
  return [kind==='TV'?'TV':kind+' '+names[lead],n+1,together??'未到',ds?.join(' / ')??'—',seconds.map(x=>x.toFixed(1)).join(' / ')];
}
console.log('| Scene | Start | Both settled (s) | Distance 瑪吉 / 莎拉 (cm) | Continuous stay 瑪吉 / 莎拉 (s) |');
console.log('|---|---:|---:|---:|---:|');
for(const kind of ['call','stroke','TV'])for(let n=0;n<6;n++)console.log('| '+run(kind,n).join(' | ')+' |');
