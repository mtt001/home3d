import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createNav} from '../docs/fpv_nav.js';
import {findPath} from '../docs/fpv_path.js';
import {findSeatPath} from '../docs/fpv_approach.js';
import {approach,travelSpeed} from '../docs/life_transition.js';
import {station} from '../docs/owner_life.js';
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
 ['watch-tv-from-kitchen',{x:280,y:600},station('tv',model.furniture,nav,{x:280,y:600}).end,0],
 ['tv-from-330-560',{x:330,y:560},station('tv',model.furniture,nav,{x:330,y:560}).end,0]
];
export async function run(hz=30){
 const {avatar,feet,THREE:T,bone}=await load();
 const mesh=avatar.root.getObjectByName('outfit-baked');
 const soles=feet.map((foot,i)=>{
  const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+'lr'[i]);
  const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
  return Array.from({length:part.vertexCount},(_,j)=>new T.Vector3()
   .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
   .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
 });
 const vertex=new T.Vector3(),oldVertex=new T.Vector3(),oldMatrices=[new T.Matrix4(),new T.Matrix4()];
 const v=new T.Vector3(),hip=new T.Vector3(),other=new T.Vector3();
 const results=[];
 for(const [name,start,goal,initial] of cases){
  let p={...start},yaw=initial,bodyYaw=initial,speed=0,travel=0,first=null,stops=0,wasMoving=false;
  let route=findPath(nav,p,goal);
  const life=name.includes('tv')||name==='living-to-sink';
  if(name.includes('tv'))route=station('tv',model.furniture,nav,p).path;
  else if(life)route=approach(nav,p,route,Math.PI,false);
  if(!route.length)throw Error('No route '+name);
  let live=false;avatar.hide();const pose=(walking,dt)=>avatar.update({x:p.x,z:p.y,yaw:bodyYaw,walking,floorWalk:live&&!process.argv.includes('--baseline'),freeWalk:true,ahead:motion.headingAhead(p,route,45,live),approach:life?(name.includes("tv")?"tv":"brew"):null,automatic:life,visible:true,dt,walkDistance:travel});
  for(let i=0;i<45;i++)pose(false,1/hz);
  let soleContacts=0,soleFlight=0,soleSlip=0,soleBelow=0,anchorSlip=0,slipAt=null,anchorAt=null,prevSupport=[false,false],anchors=[-1,-1];
  let peak=0,minMoving=Infinity,maxSlip=0,contacts=0,bothAir=0,prevFeet=null,prevSpeed=0,hipMin=Infinity,hipMax=-Infinity,collision=0,final6Speed=0;
  const frames=[];
  const l=new T.Vector3(),r=new T.Vector3(),qHead=new T.Quaternion(),headDir=new T.Vector3();
  const motionFrames=[];
  for(let frame=0;frame<hz*40&&route.length;frame++){
   live=true;const facing=-avatar.root.rotation.y;
   const remaining=Math.hypot(p.x-goal.x,p.y-goal.y);
   const maxSpeed=life?travelSpeed(speed,p,route,1/hz):150;
   const step=motion.steerRoute(p,route,{yaw,facing,speed,maxSpeed,dt:1/hz,brakeAtEnd:!life, preservePath:life,
    nav:process.argv.includes('--baseline')?null:nav});
   const q=motion.consumeRoute(p,route,step.distance);
   const d=Math.hypot(q.x-p.x,q.y-p.y),velocity=d*hz;
   if(remaining<=6)final6Speed=Math.max(final6Speed,velocity);
   if(d>1e-5&&first===null)first=frame/hz;
   if(wasMoving&&d<1e-5&&route.length)stops++;
   if(d>1e-5)wasMoving=true;
   travel+=d;p=q;yaw=step.yaw;bodyYaw=step.bodyYaw;speed=step.speed;
   pose(d>1e-5,1/hz);avatar.root.updateMatrixWorld(true);
   const fp=feet.map(f=>f.getWorldPosition(new T.Vector3()));
   const contact=fp.map(f=>f.y<=6);
   contacts+=contact.filter(Boolean).length;
   if(!contact.some(Boolean))bothAir++;
   if(prevFeet)for(let k=0;k<2;k++)if(contact[k]&&prevFeet[k].y<=6)
     maxSlip=Math.max(maxSlip,Math.hypot(fp[k].x-prevFeet[k].x,fp[k].z-prevFeet[k].z)*hz);
   let supported=0;
   for(let k=0;k<2;k++){
    let low=Infinity,slip=0,index=0;
    for(const [j,local] of soles[k].entries()){
     vertex.copy(local).applyMatrix4(feet[k].matrixWorld);
     if(vertex.y<low){low=vertex.y;index=j;}
     if(prevSupport[k]&&vertex.y<=.45&&vertex.y>=-.06){
      oldVertex.copy(local).applyMatrix4(oldMatrices[k]);
      if(oldVertex.y<=.45&&oldVertex.y>=-.06)
       slip=Math.max(slip,Math.hypot(vertex.x-oldVertex.x,vertex.z-oldVertex.z));
     }
    }
    const support=low<=.45&&low>=-.06;
    if(prevSupport[k]&&support&&anchors[k]>=0){
     const local=soles[k][anchors[k]];
     vertex.copy(local).applyMatrix4(feet[k].matrixWorld);
     oldVertex.copy(local).applyMatrix4(oldMatrices[k]);
     if(vertex.y<=.45&&vertex.y>=-.06){
      const d=Math.hypot(vertex.x-oldVertex.x,vertex.z-oldVertex.z);
      if(d>anchorSlip){anchorSlip=d;anchorAt={frame,foot:k,walking:velocity>0};}
     }
    }
    anchors[k]=index;
    if(support){supported++;soleContacts++;}
    if(low<-.06)soleBelow++;
    if(slip>soleSlip){soleSlip=slip;slipAt={frame,foot:k,low};}
    prevSupport[k]=support;oldMatrices[k].copy(feet[k].matrixWorld);
   }
   if(!supported)soleFlight++;
   prevFeet=fp;
   bone('hips').getWorldPosition(hip);
   hipMin=Math.min(hipMin,hip.y);hipMax=Math.max(hipMax,hip.y);
   bone('upperarml').getWorldPosition(l);bone('upperarmr').getWorldPosition(r);
   const chestYaw=Math.atan2(r.z-l.z,r.x-l.x);
   bone('upperlegl').getWorldPosition(l);bone('upperlegr').getWorldPosition(r);
   const hipYaw=Math.atan2(r.z-l.z,r.x-l.x);
   bone('head').getWorldQuaternion(qHead);
   headDir.set(0,0,1).applyQuaternion(qHead);
   motionFrames.push([frame,hip.y,hipYaw,chestYaw,Math.atan2(headDir.x,-headDir.z),p.x,p.y,hip.x,hip.z,Number(prevSupport[0])+2*Number(prevSupport[1])]);
   if(!nav.free(p.x,p.y))collision++;
   peak=Math.max(peak,velocity);
   if(velocity>1&&prevSpeed>100)minMoving=Math.min(minMoving,velocity);
   prevSpeed=velocity;
   frames.push([frame,+velocity.toFixed(2),+p.x.toFixed(3),+p.y.toFixed(3),hip.y,...fp.flatMap(v=>v.toArray())]);
  }
  let peakAnkle=0;
  for(let i=1;i<frames.length;i++)for(const k of [5,8])
   peakAnkle=Math.max(peakAnkle,Math.hypot(...[0,1,2].map(j=>frames[i][k+j]-frames[i-1][k+j]))*hz);
  results.push({name,start,goal,complete:!route.length,seconds:frames.length/hz,first,stops,peakAnkle,peak:+peak.toFixed(1),minAfterFast:+(Number.isFinite(minMoving)?minMoving:0).toFixed(1),soleContacts,soleFlight,soleBelow,slipAt,anchorAt,maxSoleSlipPerFrame:+soleSlip.toFixed(3),maxAnchorSlipPerFrame:+anchorSlip.toFixed(3),contacts,bothAir,maxFootSpeedOnContact:+maxSlip.toFixed(1),hipRange:+(hipMax-hipMin).toFixed(2),collision,final6Speed:+final6Speed.toFixed(1),frames,motionFrames});
 }
 return results;
}
if(process.argv[1]?.endsWith('walk_start_probe.mjs')){
 const hz=Number(process.argv[2])||30;
 const results=await run(hz);
 console.log(JSON.stringify(results,null,2));
 if(process.argv.includes('--verify'))for(const r of results){
  assert.ok(r.complete,r.name+' incomplete');
  assert.equal(r.stops,0,r.name+' interior halt');
  assert.equal(r.soleFlight,0,r.name+' double flight');
  assert.equal(r.soleBelow,0,r.name+' penetration');
  assert.ok(r.maxAnchorSlipPerFrame*hz<.1,r.name+' rolling contact slip');
  assert.ok(r.peakAnkle<550,r.name+' ankle speed');
 }
}
