// Compare the same 60 Hz rig probes on the live timeline and the gear timeline.
import {load} from './motion_fixture.mjs';
import {createJourney} from '../docs/world/journey.js';
import {leaveParty,departureEnd} from '../docs/world/journey_leave.js';
import {entryParty} from '../docs/world/journey_entry.js';
import {createLeaveActs} from '../docs/world/journey_leave_act.js';
import {createHeadingSmoother} from '../docs/world/journey_stairs.js';
import {createJourneyPoseGuard} from '../docs/world/journey_pose_guard.js';
import {roundOwner,createIndoorDogs} from '../docs/world/journey_indoor.js';
import {followStep} from '../docs/world/journey_continuity.js';
import {journeyAtHome} from '../docs/outfit_choice.js';
import {createJourneyGear,gearState} from '../docs/world/journey_gear.js';
import {makeDogRig} from '../docs/dog_rig.js';
import {readFileSync} from 'node:fs';
const model=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const {THREE:T,avatar,bone}=await load(),party=new T.Group();
const dogs=['狗-1','狗-2'].map(id=>makeDogRig(T,model.furniture.find(x=>x.id===id)));
dogs.forEach(d=>party.add(d.root));
const homes=['狗-1','狗-2'].map(id=>{const f=model.furniture.find(x=>x.id===id);return [f.x,0,f.y]}),acts=createLeaveActs({T:T,party,cx:0,cy:0}),gear=createJourneyGear({T,party,avatar});
const V=()=>new T.Vector3();
const names=['head','hips','palmr','palml','footr','footl'];
const bones=Object.fromEntries(names.map(n=>[n,bone(n)]));
if(Object.values(bones).some(b=>!b))throw Error('missing bones '+names.filter(n=>!bones[n]));
// Measure the surfaces of the rig's visible hand and equipment meshes.
// The Node fixture uses the outfit hands; the page also loads the sculpted pair.
const triangle=new T.Triangle(),near=V(),point=V(),corners=[V(),V(),V()];
function handSurfaceDistance(side,item){
  const outfit=avatar.root.getObjectByName('outfit-baked');
  const parts=outfit.userData.parts.filter(p=>new RegExp('(hand|thumb|finger)-'+side.toLowerCase()+'$').test(p.name));
  const gearMesh=item.source.visible?item.source:item.mesh;
  gearMesh.updateWorldMatrix(true,false);
  const index=gearMesh.geometry.index,count=index?.count??gearMesh.geometry.attributes.position.count;
  const faces=[];
  for(let i=0;i+2<count;i+=3){
    faces.push(corners.map((_,j)=>gearMesh.getVertexPosition(index?index.getX(i+j):i+j,V()).applyMatrix4(gearMesh.matrixWorld)));
  }
  let best=Infinity;
  for(const part of parts)for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i+=12){
    outfit.getVertexPosition(i,point).applyMatrix4(outfit.matrixWorld);
    for(const [a,b,c] of faces){
      triangle.set(a,b,c).closestPointToPoint(point,near);
      const d=point.distanceToSquared(near);
      if(Number.isFinite(d)&&d<best)best=d;
    }
    if(best<1e-6)return Math.sqrt(best);
  }
  return Math.sqrt(best);
}
export function run(withGear,brief=false,makeJourney=createJourney){
  const j=makeJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:withGear,brief}});
  const guard=createJourneyPoseGuard(T,avatar.root);
  const turn=createHeadingSmoother({rate:14}),headingTurn=createHeadingSmoother({rate:14});
  const worst={},last={},indoor=createIndoorDogs(),dogTurns=dogs.map(()=>createHeadingSmoother({rate:9}));let priorDogs=[];
  const spans=[[0,departureEnd(j.segments)+.5],[j.segments.find(s=>s.leaveBack).start-.5,j.total]];
  let yaw=0,heading=0,frames=0;
  for(const [start,end] of spans){
    turn.reset();headingTurn.reset();dogTurns.forEach(d=>d.reset());indoor.reset();priorDogs=[];Object.keys(last).forEach(k=>delete last[k]);
    for(let f=0;f<=Math.ceil((end-start)*60);f++){
      const t=Math.min(end,start+f/60),s=j.seek(t),seg=j.segments[s.segment],[x,y,z]=s.position;
      heading=headingTurn.step(Math.atan2(s.direction[2],s.direction[0])||0,1/60,f===0);
      let goal=heading+Math.PI/2;
      if(seg.face)goal=Math.atan2(seg.face[0]-x,-(seg.face[1]-z));
      yaw=turn.step(goal,1/60,f===0,14,5);
      const state=withGear?gearState(j.segments,s):{cap:!journeyAtHome(j.segments,s),pack:!journeyAtHome(j.segments,s)};
      avatar.setGear({...state,shoes:true});
      const owner={x,z,yaw};
      let gearPlay=withGear&&gear.pose(j.segments,s,owner);
      const play=gearPlay||acts.pose(j.segments,s,owner);
      avatar.update({x,z,yaw,visible:true,dt:1/60,walking:s.moving,walkDistance:s.walkDistance,time:t,play});
      avatar.root.position.y=y;
      if(gearPlay){
        // Match the page: fit the reach to the newly posed rig after a scrub.
        avatar.root.updateMatrixWorld(true);
        gearPlay=gear.pose(j.segments,s,owner);
      }
      if(withGear)guard.step(t,f>0,gearPlay?()=>avatar.pinHands(gearPlay.reaches):null);avatar.root.updateMatrixWorld(true);
      if(withGear)gear.render(j.segments,s,owner);
      const ds=leaveParty(j.segments,s,homes)??entryParty(j.segments,s,homes);
      const inside=indoor.step({segments:j.segments,sample:s,trail:j.trail,dt:1/60,held:ds});
      const points={};
      for(const n of names)points[n]=bones[n].getWorldPosition(V());
      for(let i=0;i<2;i++){
        const d=ds[i];let p=d.free?d.position.slice():inside[i].position.slice();
        if(d.place){p[0]+=(d.place[0]-p[0])*d.w;p[2]+=(d.place[2]-p[2])*d.w;}
        if(d.free&&!['leash-attach','leash-release'].includes(s.type)){const [a,b]=roundOwner(p[0],p[2],s.position);p[0]=a;p[2]=b;}
        if(withGear&&f>0)p=followStep(priorDogs[i],p,1/60,300);
        else if(!withGear&&s.type==='leash-release'&&f>0)p=followStep(priorDogs[i],p,1/60,420);
        priorDogs[i]=p.slice();
        const raw=inside[i].heading,face=dogTurns[i].step(raw,1/60,f===0,9,6);
        dogs[i].root.position.set(...p);dogs[i].update(1/60,{state:d.moving?'walk':'stand',speed:1,phase:t,heading:face});
        points[i?'sarahHead':'majiHead']=dogs[i].root.getObjectByName('head').getWorldPosition(V());
        points[i?'sarah':'maji']=dogs[i].root.getWorldPosition(V());
      }
      points.yaw=avatar.root.quaternion.clone();
      for(const [n,p] of Object.entries(points)){
        const delta=last[n]===undefined?0:n==='yaw'?p.angleTo(last[n])*180/Math.PI:p.distanceTo(last[n]);
        if(!worst[n]||delta>worst[n].value)worst[n]={value:delta,time:t,act:seg.gear??seg.act??seg.type};
        last[n]=p;
      }
      if(withGear&&seg.gear){
        const name=seg.gear.startsWith('pack')?'pack':'cap',item=gear.item(name);
        const r=play?.reaches?.[0];
        if(r?.weight>.999){
          const err=handSurfaceDistance(r.side,item);
          if(!worst.grip||err>worst.grip.value)worst.grip={value:err,time:t,act:seg.gear,phase:s.t,side:r.side,target:r.target.toArray(),palm:bones['palm'+r.side.toLowerCase()].getWorldPosition(V()).toArray()};
        }
      }
      frames++;
    }
  }
  return {duration:j.total,departure:departureEnd(j.segments),frames,worst};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
  const live=process.env.GEAR2_BASELINE_JOURNEY?(await import(process.env.GEAR2_BASELINE_JOURNEY)).createJourney:createJourney;
  console.log(JSON.stringify({live:run(false,false,live),candidate:run(true)},null,2));
}
