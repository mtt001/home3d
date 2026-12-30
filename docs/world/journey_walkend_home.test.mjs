import test from 'node:test';import assert from 'node:assert/strict';
const imp=p=>import(new URL('../../'+p,import.meta.url));
test('homecoming scripted reaches retain their targets with leads released',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
const {load}=await imp('tools/motion_fixture.mjs');const {THREE:T,avatar,bone}=await load();
const {createJourney}=await imp('docs/world/journey.js');
const {createJourneyGear,gearState}=await imp('docs/world/journey_gear.js');
const {createJourneyPoseGuard}=await imp('docs/world/journey_pose_guard.js');
const {createHeadingSmoother}=await imp('docs/world/journey_stairs.js');
const {createLeaveActs}=await imp('docs/world/journey_leave_act.js');
const {leashTurn,leashClipWeight}=await imp('docs/world/journey_leash_turn.js');
const {leaveParty}=await imp('docs/world/journey_leave.js');
const {createProps}=await imp('docs/dog_care.js');
const scene=new T.Scene(),party=new T.Group();scene.add(party);createProps(T,scene,0,0);
const gear=createJourneyGear({T,party,avatar}),acts=createLeaveActs({T,scene,party,cx:0,cy:0});
const pals=[bone('palml'),bone('palmr')],V=()=>new T.Vector3();const rows=[];
const homes=[[700,0,300],[720,0,330]];
for(const brief of [true,false]){
const j=createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:true,brief}});
const a=j.segments.find(s=>s.leaveBack).start,b=j.total;
for(const fps of [30,60])for(const speed of [1,2,4]){
 const guard=createJourneyPoseGuard(T,avatar.root),turn=createHeadingSmoother({rate:14});avatar.hide();
 let last=null,lastLeash=2,rel=null;const st={};
 for(let f=0;f<=Math.ceil((b-a)*fps/speed);f++){
  const t=Math.min(b,a+f*speed/fps),s=j.seek(t),seg=j.segments[s.segment],[x,y,z]=s.position,act=seg.gear||seg.act||seg.type;
  const ahead=j.seek(Math.min(b,t+.15)).position;j.seek(t);
  let goal=seg.face?Math.atan2(seg.face[0]-x,-(seg.face[1]-z)):Math.hypot(ahead[0]-x,ahead[2]-z)>.5?Math.atan2(ahead[0]-x,-(ahead[2]-z)):st.goal??0;
  st.goal=goal;const lt=leashTurn({segments:j.segments,s,x,z,yaw:goal});
  const yaw=turn.step(lt.yaw,speed/fps,f===0||lt.turning,14,5),owner={x,z,yaw};
  const party2=leaveParty(j.segments,s,homes),leash=party2?party2.map(d=>d.leash):[1,1];
  avatar.setGear({shoes:true,...gearState(j.segments,s)});
  const w=['leash-attach','leash-release'].includes(s.type)?leashClipWeight(s.type,s.t):0;
  let clip=w>0?{bend:w,reaches:[0,1].map(i=>({side:i?'R':'L',weight:w,style:'clip',target:V().set(party2[i].position[0]+4,38,party2[i].position[2]+4)}))}:undefined;
  let gp=gear.pose(j.segments,s,owner);const play=gp??acts.pose(j.segments,s,owner)??clip;
  avatar.update({x,z,yaw,visible:true,dt:1/fps,walking:s.moving,walkDistance:s.walkDistance,time:t,play,holdLeash:leash,playback:speed,stepFacing:!!lt.turning,turnIn:!!seg.act,stairAt:null});
  avatar.root.position.y=y;avatar.root.updateMatrixWorld(true);
  if(gp||seg.gear)gp=gear.pose(j.segments,s,owner);
  guard.step(t,f>0,gp?()=>avatar.pinHands(gp.reaches):null,true,speed/fps);
  const hold=w*w*w;if(hold>0&&clip){for(const r of clip.reaches){r.contact=new T.Vector3(0,.18,0);r.weight=hold;}if(play===clip)avatar.pinHands(clip.reaches);}
  avatar.root.updateMatrixWorld(true);
  const h=pals.map(p=>p.localToWorld(V().set(0,.18,0))),own=h.map(p=>avatar.root.worldToLocal(p.clone()));
  const key=(lt.turning&&!seg.act?'turn:':'')+act;const r=rows[rows.length]={brief,fps,speed,t:+(t-a).toFixed(3),act,seg:s.segment,u:+s.t.toFixed(3),leash:leash[0],
   own:own.map(p=>p.toArray().map(v=>+v.toFixed(2))),step:last?Math.max(...own.map((p,k)=>p.distanceTo(last[k]))):0,
   err:play?.reaches?.filter(q=>q.weight>.97).map(q=>+h[q.side==='R'?1:0].distanceTo(q.target).toFixed(2))??[]};
  last=own;
 }}}

// Every pace on its own, at the moment the hand gives the thing up: a mean or a best value hides a miss.
for(const act of ['stow','keysBack']){
 const runs=new Map();
 for(const r of rows)if(r.act===act&&r.err.length){const k=[r.brief,r.fps,r.speed].join(' ');(runs.get(k)??runs.set(k,[]).get(k)).push(r);}
 assert.equal(runs.size,act==='stow'?12:6,act+' runs');   // the short way home has no keys
 for(const [k,list] of runs){
  const at=list.reduce((a,b)=>Math.abs(b.u-.58)<Math.abs(a.u-.58)?b:a),miss=Math.max(...at.err);
  assert.ok(miss<3.5,act+' '+k+': hand '+miss+' cm from its place');
 }
}
});
