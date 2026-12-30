// The journey player's own order of work at home, headless, for tests of the going out and coming home.
import {readFileSync} from 'node:fs';
const ROOT=new URL('../',import.meta.url);
// `figure` is one of the page's body choices ('real' or 'b'); without it, the plain headless figure.
export async function setup(figure){
  const imp=p=>import(new URL(p,ROOT));
  const load=figure?async()=>(await imp('tools/figure_fixture.mjs')).loadFigure(figure):(await imp('tools/motion_fixture.mjs')).load;
  const {THREE:T,avatar,bone}=await load();
  const m={};
  for(const n of ['journey','journey_gear','journey_pose_guard','journey_stairs','journey_leave_act','journey_leave','journey_leash_turn','journey_entry','journey_indoor','journey_continuity','journey_hands','journey_gait'])m[n]=await imp('docs/world/'+n+'.js');
  const {createProps}=await imp('docs/dog_care.js'),L=await imp('docs/avatar_leashes.js'),{makeDogRig}=await imp('docs/dog_rig.js');
  const model=JSON.parse(readFileSync(new URL('docs/model.json',ROOT)));
  const items=['狗-1','狗-2'].map(id=>model.furniture.find(x=>x.id===id));
  return {T,avatar,bone,m,createProps,L,makeDogRig,items};
}
// `drag:[from,to]` in place of `span`: the slider is dragged to `from`, as journey_player.js takes it, and it plays on.
// With `slide:{every,step}` it stays paused instead, and the slider goes on by `step` s every `every` frames.
export function run(C,{fps=60,brief=false,span,drag,slide,onFrame}){
  const {T,avatar,m,createProps,L,makeDogRig,items}=C;
  const scene=new T.Scene(),party=new T.Group();scene.add(party);createProps(T,scene,0,0);
  const gear=m.journey_gear.createJourneyGear({T,party,avatar}),acts=m.journey_leave_act.createLeaveActs({T,scene,party,cx:0,cy:0});
  if(drag)gear.home();   // the page has built them before there is a slider to drag
  const j=m.journey.createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:true,brief}});
  const S=j.segments,out=S.find(s=>s.leaveEnd),back=S.find(s=>s.leaveBack);
  const spans={out:[0,out.start+out.duration],back:[back.start,j.total]};
  const [a,b]=drag??spans[span];
  const guard=m.journey_pose_guard.createJourneyPoseGuard(T,avatar.root);
  const H=m.journey_stairs.createHeadingSmoother,bodyTurn=H({rate:14}),ownerTurn=H({rate:14}),dogTurns=[H({rate:9}),H({rate:9})];
  const gaitFeeds=[m.journey_gait.createGaitFeed(),m.journey_gait.createGaitFeed()];
  const indoor=m.journey_indoor.createIndoorDogs();
  const leashes=L.createWorldLeashes({THREE:T,scene:party}),rope={amounts:[],taut:[]};
  let limbs=null,readPalms=m.journey_hands.createPalms(T,avatar.root);
  const rigs=items.map(item=>{const rig=makeDogRig(T,item);party.add(rig.root);return rig;});
  const homes=items.map(i=>[i.x,0,i.y]);
  const previousDogs=[];
  avatar.root.position.set(0,0,0);avatar.hide?.();
  const dt=1/fps,clipContact=new T.Vector3(0,.18,0);
  for(let f=0;;f++){
    const time=Math.min(b,a+(slide?Math.floor(f/slide.every)*slide.step:f*dt));
    const s=slide?j.seek(time):f?j.update(dt):j.seek(a);
      if(Math.abs(s.time-time)>1e-6&&f)Object.assign(s,j.seek(time));
    const seek=Boolean(drag)&&(slide?f%slide.every===0:!f),passed=slide?0:dt;   // story time that goes by
    const [x,y,z]=s.position,seg=S[s.segment];
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const bodyHeading=bodyTurn.step(heading,dt,!f);
    const px=x,pz=z;
    const entryDogs=m.journey_leave.leaveParty(S,s,homes)??m.journey_entry.entryParty(S,s,homes);
    const indoorOut=indoor.step({segments:S,sample:s,trail:j.trail,dt,held:entryDogs});
    const dogPositions=rigs.map((rig,i)=>{
      let [dx,dy,dz]=indoorOut[i].position;
      const place=entryDogs[i].place;
      if(place){const w=entryDogs[i].w;dx+=(place[0]-dx)*w;dz+=(place[2]-dz)*w;}
      if(entryDogs[i].free){
        [dx,dy,dz]=entryDogs[i].position;
        if(!['leash-attach','leash-release'].includes(s.type))[dx,dz]=m.journey_indoor.roundOwner(dx,dz,s.position);
      }
      return [dx,dy,dz];
    });
    const homeAct=s.time<=m.journey_leave.departureEnd(S)+2||s.time>=back.start-2;
    dogPositions.forEach((p,i)=>{
      const blend=s.type==='leash-release';
      let next;
      if(homeAct&&f)next=m.journey_continuity.followStep(previousDogs[i],p,dt,300);
      else next=blend?m.journey_continuity.followStep(previousDogs[i],p,dt,220):p;
      previousDogs[i]=dogPositions[i]=next;
    });
    const tips=[],dogs=[];
    rigs.forEach((rig,i)=>{
      const [dx,dy,dz]=dogPositions[i],prev=j.trail(105),free=entryDogs[i];
      const gait=gaitFeeds[i].step([dx,dy,dz],s.time,false,1);
      const rawA=indoorOut[i].heading;
      const faceYaw=dogTurns[i].step(Number.isFinite(rawA)?rawA:heading,dt,!f,9,6);
      rig.root.rotation.order='YZX';rig.root.position.set(dx,dy,dz);
      const walk=(free.place&&free.moving)||(free.free&&free.moving);
      rig.update(dt,{heading:faceYaw,state:free.sit?'sit':walk?'walk':!s.moving?'stand':gait.moving?'walk':'stand',speed:gait.speed,phase:gait.phase,stride:gait.stride});
      rig.root.userData.setHarness?.(free.leash>0||s.type==='leash-attach'&&s.t>=.18);
      rig.root.updateMatrixWorld(true);
      tips.push(L.worldDogTip(T,rig.root));
      dogs.push({x:dx,z:dz,heading:faceYaw,item:items[i]});
    });
    const clipT=['leash-attach','leash-release'].includes(s.type)?s.t:-1;
    const clipW=clipT<0?0:m.journey_leash_turn.leashClipWeight(s.type,clipT);
    let play=clipW>0?{bend:clipW,reaches:tips.map((tip,i)=>tip&&{side:i?'R':'L',weight:clipW,style:'clip',target:new T.Vector3(tip.x,tip.y-y,tip.z)}).filter(Boolean)}:undefined;
    let ownerYaw=bodyHeading+Math.PI/2;
    if(seg.face&&!play?.reaches.length)ownerYaw=Math.atan2(seg.face[0]-px,-(seg.face[1]-pz));
    const leadTurn=m.journey_leash_turn.leashTurn({segments:S,s,x:px,z:pz,cx:0,cy:0,yaw:ownerYaw});
    ownerYaw=leadTurn.yaw;
    avatar.setGear({shoes:m.journey_leave.shoesOn(S,s),...m.journey_gear.gearState(S,s)});
    const gearOwner={x:px,z:pz,yaw:0};
    let gearPlay=null;
    ownerYaw=ownerTurn.step(ownerYaw,passed,!f||leadTurn.turning,14,5);
    gearOwner.yaw=ownerYaw;
    gearPlay=gear.pose(S,s,gearOwner,seek);
    const actPlay=gearPlay?null:acts.pose(S,s,gearOwner);
    const usePlay=gearPlay??actPlay??play;
    const body={x:px,z:pz,yaw:ownerYaw,play:usePlay,holdLeash:entryDogs.map(d=>d.leash),stairBackwards:false,stairAt:null,
      stepFacing:!!leadTurn.turning,turnIn:!!seg.act,snapFacing:!!leadTurn.turning&&!f,walking:!!s.moving,walkDistance:s.walkDistance,playback:1,visible:true,dt:seek?0:dt,
      dogs:!s.moving?dogPositions.map(([a,,c])=>({x:a,y:c})):[],cx:0,cy:0,greet:false,time:s.time,snap:seek&&guard.snap};
    avatar.update(body);
    if(seek&&(gearPlay||S[s.segment-1]?.gear))for(let i=0;i<3;i++){
      avatar.root.position.y=y;avatar.root.updateMatrixWorld(true);
      if(gearPlay){gearPlay=gear.pose(S,s,gearOwner,true);body.play=gearPlay;}
      avatar.update(body);
    }
    avatar.root.position.y=y;
    if(gearPlay||seg.gear){avatar.root.updateMatrixWorld(true);gearPlay=gear.pose(S,s,gearOwner,seek);}
    if(seek){
      gearPlay=m.journey_pose_guard.settleScrub?.({avatar,body,play,floor:y,dt:0,
        gearPose:fitted=>gear.pose(S,s,gearOwner,fitted),actPose:()=>acts.pose(S,s,gearOwner)})??null;
      guard.reset();
    }
    guard.step(s.time,true,gearPlay?()=>avatar.pinHands(gearPlay.reaches):null,true,passed);
    const hold=clipW*clipW*clipW;
    if(hold>0&&play?.reaches){for(const r of play.reaches){r.contact=clipContact;r.weight=hold;}avatar.pinHands(play.reaches);}
    guard.calm?.(f?passed:0);
    avatar.root.updateMatrixWorld(true);
    gear.render(S,s,gearOwner);
    const {held}=readPalms(px,pz,y,heading);
    acts.props(S,s,held);
    rope.hands=held;rope.tips=tips;rope.dt=dt;rope.yaw=-L.facingOf(avatar.root.quaternion);rope.clipping=clipW>0;
    rope.body=null;rope.limbs=(limbs??=L.createLimbCapsules(T,avatar.root))();
    for(let i=0;i<2;i++){rope.amounts[i]=entryDogs[i].leash;rope.taut[i]=false;}
    leashes.update(rope);
    party.updateMatrixWorld(true);
    onFrame({f,s,seg,time:s.time,j,S,gear,party,scene,dogs,leashes,limbs:rope.limbs,entryDogs,play:usePlay,gearPlay,held,owner:gearOwner,rigs,tips});
    if(slide?f*slide.step>=(b-a+slide.step)*slide.every:time>=b)break;
  }
}
