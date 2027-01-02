// Reconstructed 38-hour storyDay run. The owner holds each station until the
// next row. --live loads only the pinned brain from local Git; --raw emits
// every overlapping sample. Distances are projected centimetres.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createNav} from '../docs/fpv_nav.js';
import {station,storyAt} from '../docs/owner_life.js';
import {applyKitchenPhoto} from '../docs/kitchen_photo.js';
import {makeDogBrain as current} from '../docs/dog_brain.js';
const args=new Set(process.argv.slice(2));
// Run the same schedule serially, isolating mutable state between brains.
// Use --live or --new alone for individual event logs.
if(!args.has('--live')&&!args.has('--new')){
  for(const mode of ['--live','--new']){
    const output=execFileSync(process.execPath,[fileURLToPath(import.meta.url),mode,...args],
      {encoding:'utf8',maxBuffer:32*1024*1024});
    if(args.has('--raw'))process.stdout.write(output);
    else console.log(output.trimEnd().split('\n').at(-1));
  }
  process.exit(0);
}
const url=new URL('../docs/dog_brain.js',import.meta.url);
let makeDogBrain=current;
if(args.has('--live')){
  const src=execFileSync('git',['show','origin/main:docs/dog_brain.js'],{cwd:new URL('../',import.meta.url),encoding:'utf8'})
    .replace(/from (['"])(\.\/[^'"]+)\1/g,(_,q,p)=>'from '+q+new URL(p,url).href+q);
  ({makeDogBrain}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64')));
}
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture);
const brain=makeDogBrain(model,model.furniture,{seed:+process.env.SEED||1,storage:null});
const dt=.1,start=Date.parse('2027-01-01T05:30:00+08:00'),seconds=38*3600;
let owner=nav.spawn(),activity=null,rowId=null,minute=-1,run=null;
let overlap=0,deepest=0,longest=0,events=0,maxSpeed=0,maxTurn=0,prev=null;
let frontWait=0,doorWait=0,frontRun=[0,0],doorRun=[0,0];
const reached=[new Set(),new Set()];
const doors=(model.openings||[]).filter(o=>o.type==='door')
  .map(o=>({x:(o.x0+o.x1)/2,y:(o.y0+o.y1)/2}));
const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
// Shared standing envelope estimated from sculpt sections. Seated heads and
// individual posture changes are not resolved by this diagnostic.
const discs=[[-13,12],[0,12],[11,11],[21,10],[28,7],[32,3]];
function depth(a,b){
  if(Math.abs((a.elevation||0)-(b.elevation||0))>20)return 0;
  if(Math.hypot(a.x-b.x,a.y-b.y)>85)return 0;
  let d=0;
  for(const [s,r] of discs)for(const [t,w] of discs){
    d=Math.max(d,r+w-Math.hypot(a.x+s*Math.cos(a.heading)-b.x-t*Math.cos(b.heading),
      a.y+s*Math.sin(a.heading)-b.y-t*Math.sin(b.heading)));
  }
  return d;
}
for(let i=0;i<seconds/dt;i++){
  const ms=start+i*dt*1000,m=Math.floor(i*dt/60);
  if(m!==minute){
    minute=m;
    const row=storyAt(ms,{holiday:false}),id=row[1]+'@'+row[0];
    if(id!==rowId){
      rowId=id;
      const at=station(row[1],model.furniture,nav,owner);
      if(at){owner={...at.end,yaw:at.yaw};activity={id:row[1],...owner,itemId:at.itemId};}
      else activity={id:row[1],...owner};
    }
    brain.setRoutine(new Date(ms));
    const hour=((ms/3600000+8)%24+24)%24;
    brain.setLivingRoom({hour,life:true,tuckIn:true,dogLife:true,dogPair:true,needs:brain.needs,
      owner,ownerActivity:activity,tv:activity?.id==='tv',seatItemId:activity?.itemId});
  }
  const poses=brain.update(dt),d=depth(...poses);
  if(prev)for(let j=0;j<2;j++){
    maxSpeed=Math.max(maxSpeed,Math.hypot(poses[j].x-prev[j].x,poses[j].y-prev[j].y)/dt);
    maxTurn=Math.max(maxTurn,Math.abs(angle(poses[j].heading-prev[j].heading))/dt);
  }
  for(let j=0;j<2;j++){
    const p=poses[j],waiting=!!p.bound&&!p.sofa&&p.speed<1&&p.state==='stand';
    const dx=p.x-owner.x,dy=p.y-owner.y,yaw=owner.yaw||0;
    const front=waiting&&Math.hypot(dx,dy)<85&&dx*Math.sin(yaw)-dy*Math.cos(yaw)>0;
    const door=waiting&&doors.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<40);
    frontRun[j]=front?frontRun[j]+dt:0;doorRun[j]=door?doorRun[j]+dt:0;
    frontWait=Math.max(frontWait,frontRun[j]);doorWait=Math.max(doorWait,doorRun[j]);
    if(p.state==='eat')reached[j].add('food');
    if(p.sofa==='sleep')reached[j].add('bed');
    if(Math.hypot(dx,dy)<75)reached[j].add('owner');
    if(p.activity==='water'||p.state==='drink')reached[j].add('water');
  }
  prev=poses.map(p=>({...p}));
  if(d>0){
    overlap+=dt;deepest=Math.max(deepest,d);
    const sample={time:new Date(ms+8*3600000).toISOString().slice(0,19),depth:+d.toFixed(2),
      activity:activity?.id,dogs:poses.map(p=>({x:+p.x.toFixed(1),y:+p.y.toFixed(1),state:p.state,sofa:p.sofa,activity:p.activity}))};
    if(!run){run={first:sample,seconds:0,peak:sample};events++;}
    run.seconds+=dt;if(d>run.peak.depth)run.peak=sample;
    if(args.has('--raw'))console.log(JSON.stringify({sample}));
  }else if(run){
    longest=Math.max(longest,run.seconds);
    console.log(JSON.stringify({event:{...run,seconds:+run.seconds.toFixed(1)}}));run=null;
  }
}
if(run){longest=Math.max(longest,run.seconds);console.log(JSON.stringify({event:run}));}
console.log(JSON.stringify({summary:{source:'reconstructed storyDay; station holds, no travel interpolation',
  version:args.has('--live')?'origin/main':'candidate',seed:+process.env.SEED||1,dt,hours:38,events,overlapSeconds:+overlap.toFixed(1),
  deepestCm:+deepest.toFixed(2),frontWaitSeconds:+frontWait.toFixed(1),
  doorwayWaitSeconds:+doorWait.toFixed(1),reached:reached.map(s=>[...s]),longestSeconds:+longest.toFixed(1),maxSpeed:+maxSpeed.toFixed(2),maxTurn:+maxTurn.toFixed(2)}}));
