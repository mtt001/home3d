import {readFileSync} from 'node:fs';
import {createNav} from '../docs/fpv_nav.js';
import {findPath} from '../docs/fpv_path.js';
import {findSeatPath} from '../docs/fpv_approach.js';
import {approach,travelSpeed} from '../docs/life_transition.js';
import * as motion from '../docs/fpv_route.js';
import {load} from './motion_fixture.mjs';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
const near=(x,y)=>nav.nearestFree({x,y});
const sofa=model.furniture.find(f=>f.category==='daybed');
const sofaApproach=start=>findSeatPath(nav,start,sofa,model).at(-1);
export const cases=[
 ['living-to-sink',{x:640,y:330},{x:280,y:600},0],
 ['sofa-to-balcony',sofaApproach({x:780,y:330}),near(20,600),-Math.PI/2],
 ['half-turn',near(640,330),near(720,330),-Math.PI/2],
 ['start-stop-150',near(640,330),near(790,330),Math.PI/2],
 ['watch-tv-from-kitchen',{x:280,y:600},sofaApproach({x:280,y:600}),0]
];
export async function run(){
 const {avatar,feet,THREE:T,bone}=await load();
 const v=new T.Vector3(),hip=new T.Vector3(),other=new T.Vector3();
 const results=[];
 for(const [name,start,goal,initial] of cases){
  let p={...start},yaw=initial,bodyYaw=initial,speed=0,travel=0,first=null,stops=0,wasMoving=false;
  let route=findPath(nav,p,goal);
  const life=name==='watch-tv-from-kitchen';
  if(life)route=approach(nav,p,route,0,true);
  if(!route.length)throw Error('No route '+name);
  const pose=(walking,dt)=>avatar.update({x:p.x,z:p.y,yaw:bodyYaw,walking,freeWalk:true,visible:true,dt,walkDistance:travel});
  for(let i=0;i<90;i++)pose(false,1/60);
  let peak=0,minMoving=Infinity,maxSlip=0,contacts=0,bothAir=0,prevFeet=null,prevSpeed=0,hipMin=Infinity,hipMax=-Infinity,collision=0,final6Speed=0;
  const frames=[];
  for(let frame=0;frame<60*40&&route.length;frame++){
   const facing=-avatar.root.rotation.y;
   const remaining=Math.hypot(p.x-goal.x,p.y-goal.y);
   const maxSpeed=life?travelSpeed(speed,p,route,1/60):150;
   const step=motion.steerRoute(p,route,{yaw,facing,speed,maxSpeed,dt:1/60,brakeAtEnd:!life,
    nav:process.argv.includes('--baseline')||life?null:nav});
   const q=motion.consumeRoute(p,route,step.distance);
   const d=Math.hypot(q.x-p.x,q.y-p.y),velocity=d*60;
   if(remaining<=6)final6Speed=Math.max(final6Speed,velocity);
   if(d>1e-5&&first===null)first=frame/60;
   if(wasMoving&&d<1e-5&&route.length)stops++;
   if(d>1e-5)wasMoving=true;
   travel+=d;p=q;yaw=step.yaw;bodyYaw=step.bodyYaw;speed=step.speed;
   pose(d>1e-5,1/60);avatar.root.updateMatrixWorld(true);
   const fp=feet.map(f=>f.getWorldPosition(new T.Vector3()));
   const contact=fp.map(f=>f.y<=6);
   contacts+=contact.filter(Boolean).length;
   if(!contact.some(Boolean))bothAir++;
   if(prevFeet)for(let k=0;k<2;k++)if(contact[k]&&prevFeet[k].y<=6)
     maxSlip=Math.max(maxSlip,Math.hypot(fp[k].x-prevFeet[k].x,fp[k].z-prevFeet[k].z)*60);
   prevFeet=fp;
   bone('upperlegl').getWorldPosition(hip);bone('upperlegr').getWorldPosition(other);hip.lerp(other,.5);
   hipMin=Math.min(hipMin,hip.y);hipMax=Math.max(hipMax,hip.y);
   if(!nav.free(p.x,p.y))collision++;
   peak=Math.max(peak,velocity);
   if(velocity>1&&prevSpeed>100)minMoving=Math.min(minMoving,velocity);
   prevSpeed=velocity;
   frames.push([frame, +velocity.toFixed(2),...fp.map(f=>+f.y.toFixed(2))]);
  }
  results.push({name,start,goal,complete:!route.length,seconds:frames.length/60,first,stops,peak:+peak.toFixed(1),minAfterFast:+(Number.isFinite(minMoving)?minMoving:0).toFixed(1),contacts,bothAir,maxFootSpeedOnContact:+maxSlip.toFixed(1),hipRange:+(hipMax-hipMin).toFixed(2),collision,final6Speed:+final6Speed.toFixed(1),frames});
 }
 return results;
}
if(process.argv[1]?.endsWith('walk_start_probe.mjs')){
 const results=await run();
 console.log(JSON.stringify(results,null,2));
}
