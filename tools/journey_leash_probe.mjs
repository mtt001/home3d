// Exercise the same journey poses as the player with the loaded, drawn bones.
import {load} from './motion_fixture.mjs';
import {drawnFeet} from './home_jump_fixture.mjs';
import {createJourney} from '../docs/world/journey.js';
import {createHeadingSmoother} from '../docs/world/journey_stairs.js';
import {createLeaveActs} from '../docs/world/journey_leave_act.js';
import {createJourneyGear,gearState} from '../docs/world/journey_gear.js';
import {leaveParty,shoesOn} from '../docs/world/journey_leave.js';
import {inJourneyCabin} from '../docs/world/journey_view.js';
import {makeDogRig} from '../docs/dog_rig.js';
import {worldDogTip} from '../docs/avatar_leashes.js';
let turn,clipWeight;
try { ({leashTurn:turn,leashClipWeight:clipWeight}=await import('../docs/world/journey_leash_turn.js')); }
catch(e){if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;}
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

export async function probeLeash({wait=2,brief=false,reverse=false}={}){
  const {THREE:T,avatar,bone,feet}=await load();
  const soles=drawnFeet(T,avatar,feet);
  const party=new T.Group(),scene=new T.Scene();scene.add(party);party.add(avatar.root);
  const rigs=['瑪吉','莎拉'].map(id=>{const r=makeDogRig(T,{id});party.add(r.root);return r;});
  const gear=createJourneyGear({T,party,avatar,cx:0,cy:0}),acts=createLeaveActs({T,scene,party,cx:0,cy:0});
  const j=createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{brief}});
  const bodyTurn=createHeadingSmoother({rate:14}),ownerTurn=createHeadingSmoother({rate:14});
  const at=n=>bone(n).getWorldPosition(new T.Vector3());
  const results={};
  for(const name of reverse?['take','clip']:['take','clip','release']){
    const seg=j.segments.find(s=>s.act===name);
    let prev=null,contacts=null,peaks={hip:0,wrist:0,both:0,slide:0,reach:0,angleAtReach:0,firstReachAngle:0,contact:0,shinMin:Infinity,shinMax:0};
    // Warm up on the actual approach, without seeking across the act boundary.
    const lo=Math.floor((seg.start-4)*60),hi=Math.ceil((seg.start+seg.duration+(reverse?4:.12))*60);
    if(reverse){j.reset();j.seek(hi/60);if(!j.returnHome())throw Error('Cannot return from the foyer');}
    for(let f=reverse?hi:lo;reverse?f>=lo:f<=hi;f+=reverse?-1:1){
      const time=f/60,s=j.seek(time),[x,y,z]=s.position,sg=j.segments[s.segment];
      const heading=Math.atan2(s.direction[2],s.direction[0])||0;
      const body=bodyTurn.step(heading,1/60);
      let yaw=(inJourneyCabin(s.position,s.type)&&!s.moving?Math.PI:body)+Math.PI/2;
      const dogs=leaveParty(j.segments,s,[[770,0,255],[835,0,300]])??[];
      const tips=rigs.map((rig,i)=>{
        const d=dogs[i];if(!d?.position)return null;
        const [dx,dy,dz]=d.position,ang=Math.atan2(z-dz,x-dx);
        rig.root.position.set(dx,dy,dz);rig.update(1/60,{heading:ang,state:d.moving?'walk':'stand'});
        rig.root.userData.setHarness?.(d.leash>0||s.type==='leash-attach'&&s.t>=.18);
        rig.root.updateMatrixWorld(true);return worldDogTip(T,rig.root);
      });
      const ct=['leash-attach','leash-release'].includes(s.type)?s.t:-1;
      const cw=ct<0?0:clipWeight?clipWeight(s.type,ct):s.type==='leash-attach'?smooth(ct/.18)*smooth((1-ct)/.12):smooth(ct/.16)*smooth((.9-ct)/.14);
      let play=cw>0?{bend:cw,reaches:tips.map((p,i)=>p&&({side:i?'R':'L',weight:cw,style:'clip',target:new T.Vector3(p.x,p.y-y,p.z)})).filter(Boolean)}:undefined;
      if(!turn&&play?.reaches.length){
        const mx=play.reaches.reduce((a,r)=>a+r.target.x,0)/play.reaches.length-x;
        const mz=play.reaches.reduce((a,r)=>a+r.target.z,0)/play.reaches.length-z;
        yaw+=delta(Math.atan2(mx,-mz),yaw)*smooth(cw*1.6);
      }
      if(sg.face&&!play?.reaches.length)yaw=Math.atan2(sg.face[0]-x,-(sg.face[1]-z));
      const lead=turn?.({segments:j.segments,s,x,z,yaw})??{yaw};
      yaw=lead.yaw;
      yaw=ownerTurn.step(yaw,1/60,!!lead.turning,14,5);
      avatar.setGear({...gearState(j.segments,s),shoes:shoesOn(j.segments,s)});
      const pose=gear.pose(j.segments,s)??acts.pose(j.segments,s,{x,z,yaw})??play;
      avatar.update({x,z,yaw,play:pose,holdLeash:dogs.map(d=>d.leash),walking:s.moving,walkDistance:s.walkDistance,visible:true,dt:1/60,stepFacing:!!lead.turning});
      avatar.root.position.y=y;avatar.root.updateMatrixWorld(true);gear.render(j.segments,s);
      const side=at('upperlegr').sub(at('upperlegl'));
      if(sg.act===name){
        for(const side of ['l','r']){
          const len=at('lowerleg'+side).distanceTo(at('foot'+side));
          peaks.shinMin=Math.min(peaks.shinMin,len);peaks.shinMax=Math.max(peaks.shinMax,len);
        }
      }
      const now={hip:Math.atan2(side.z,side.x),wr:[at('palml'),at('palmr')],feet:soles()};
      if(prev&&s.time>=seg.start-.15&&s.time<=seg.start+seg.duration+.1){
        peaks.hip=Math.max(peaks.hip,Math.abs(delta(now.hip,prev.hip))*180/Math.PI);

        const jump=Math.max(...now.wr.map((p,i)=>p.distanceTo(prev.wr[i])));
        if(jump>peaks.wrist){peaks.wrist=jump;peaks.at={time,act:sg.act,t:s.t,cw,yaw,root:avatar.root.rotation.y};}
        peaks.both=Math.max(peaks.both,Math.min(...now.feet));
      }
      if(contacts&&s.time>=seg.start-.15&&s.time<=seg.start+seg.duration+.1){
        contacts.forEach(({index},i)=>{
          const p=soles.point(i,index);
          if(prev.feet[i]<=.5&&p.y<=.5){
            const d=Math.hypot(p.x-contacts[i].point.x,p.z-contacts[i].point.z);
            if(d>peaks.slide){peaks.slide=d;peaks.slideAt={time,i,turning:lead.turning,prev:prev.feet[i],now:p.y};}
          }
        });
      }
      contacts=[0,1].map(i=>soles.contact(i));
      if(sg.act===name&&pose?.reaches?.some(r=>r.weight>.05)){
        peaks.firstReachAngle=Math.max(peaks.firstReachAngle,Math.abs(delta(lead.yaw,-avatar.root.rotation.y))*180/Math.PI);
      }
      if(sg.act===name&&pose?.reaches?.some(r=>r.weight>.999)){
        peaks.reach++;
        peaks.angleAtReach=Math.max(peaks.angleAtReach,Math.abs(delta(lead.yaw,-avatar.root.rotation.y))*180/Math.PI);
        for(const r of pose.reaches.filter(r=>r.weight>.999)){
          const p=at(r.side==='L'?'palml':'palmr');
          peaks.contact=Math.max(peaks.contact,p.distanceTo(r.target));
        }
      }
      prev=now;
      if(wait)await new Promise(r=>setTimeout(r,wait));
    }
    results[name]=peaks;
  }
  return results;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)console.log(await probeLeash());
