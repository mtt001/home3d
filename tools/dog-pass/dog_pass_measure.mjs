import {readFileSync} from 'node:fs';
const root=process.argv[2]||decodeURI(new URL('../..',import.meta.url).pathname).replace(/\/$/,''),start=+(process.argv[3]||0),end=+(process.argv[4]||120);
const {makeDogBrain}=await import('file://'+root+'/docs/dog_brain.js');
const sofa={x:810,y:180,yaw:-Math.PI/2,id:'tv',itemId:'客廳-2'};
let rows=[];
for(let seed=start;seed<end;seed++){
 const m=JSON.parse(readFileSync(root+'/docs/model.json')),b=makeDogBrain(m,m.furniture,{seed});
 b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,hour:12,owner:{x:780,y:330}});
 for(let i=0;i<(5+seed)*10;i++)b.update(.1);
 b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tv:true,hour:12,owner:sofa,ownerActivity:sofa,seatItemId:sofa.itemId});
 let run=0,max=0,total=0,under=0,min=Infinity,first=null,rise=null;const up=new Set();
 for(let i=0;i<6000;i++){
 b.update(.05);const [p,q]=b.poses;const d=Math.hypot(p.x-q.x,p.y-q.y);
 min=Math.min(min,d);if(d<25){run++;total++;max=Math.max(max,run);}else run=0;
 if(d<12)under++;
 for(const r of b.poses){if(r.elevation>10&&rise===null)rise=i*.05;if(['sleep','watch'].includes(r.sofa)){up.add(r.id);if(first===null)first=i*.05;}}
 }
 rows.push({seed,min:+min.toFixed(1),max:+(max*.05).toFixed(2),total:+(total*.05).toFixed(2),under:+(under*.05).toFixed(2),up:up.size,first,rise});
}
console.log(JSON.stringify(rows));
