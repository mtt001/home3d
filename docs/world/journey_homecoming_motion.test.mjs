import test from 'node:test';
import assert from 'node:assert/strict';
const imp=p=>import(new URL('../../'+p,import.meta.url));
test('door transfers respect body-relative motion rates at 60, 30 and 10 Hz',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
const {load}=await imp('tools/motion_fixture.mjs');
const {createJourney}=await imp('docs/world/journey.js');
const {createJourneyGear,gearState}=await imp('docs/world/journey_gear.js');
const {createJourneyPoseGuard}=await imp('docs/world/journey_pose_guard.js');
const {createHeadingSmoother}=await imp('docs/world/journey_stairs.js');
const {createLeaveActs}=await imp('docs/world/journey_leave_act.js');
const {createProps}=await imp('docs/dog_care.js');
const {THREE:T,avatar,bone}=await load(),scene=new T.Scene(),party=new T.Group();scene.add(party);createProps(T,scene,0,0);
const gear=createJourneyGear({T,party,avatar}),acts=createLeaveActs({T,scene,party,cx:0,cy:0});
const j=createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear:true}});
const V=()=>new T.Vector3(),q=()=>new T.Quaternion(),head=bone('head'),pals=[bone('palml'),bone('palmr')];
for(const fps of [60,30,10]){
 const guard=createJourneyPoseGuard(T,avatar.root),turn=createHeadingSmoother({rate:14}),last={},worst={};
 function record(n,value,t,act){if(!worst[n]||value>worst[n].value)worst[n]={value:+value.toFixed(3),t:+t.toFixed(3),act};}
 const spans=[[0,j.segments.find(s=>s.leaveEnd).start+j.segments.find(s=>s.leaveEnd).duration],[j.segments.find(s=>s.leaveBack).start,j.total]];
 for(const [a,b] of spans){
  guard.reset();turn.reset();for(const k of Object.keys(last))delete last[k];
  for(let f=0;f<=Math.ceil((b-a)*fps);f++){
   const t=Math.min(b,a+f/fps),s=j.seek(t),seg=j.segments[s.segment],[x,y,z]=s.position,act=seg.gear||seg.act||seg.type;
   const ahead=j.seek(Math.min(b,t+.15)).position;j.seek(t);
   const goal=seg.face?Math.atan2(seg.face[0]-x,-(seg.face[1]-z)):Math.hypot(ahead[0]-x,ahead[2]-z)>.5?Math.atan2(ahead[0]-x,-(ahead[2]-z)):0;
   const yaw=turn.step(goal,1/fps,f===0,14,5),owner={x,z,yaw};
   avatar.setGear({shoes:true,...gearState(j.segments,s)});
   let gp=gear.pose(j.segments,s,owner),play=gp||acts.pose(j.segments,s,owner);
   avatar.update({x,z,yaw,visible:true,dt:1/fps,walking:s.moving,walkDistance:s.walkDistance,time:t,play});
   avatar.root.position.y=y;avatar.root.updateMatrixWorld(true);
   if(gp||seg.gear)gp=gear.pose(j.segments,s,owner);
   guard.step(t,f>0,gp?()=>avatar.pinHands(gp.reaches):null,true,1/fps);
   avatar.root.updateMatrixWorld(true);gear.render(j.segments,s,owner);
   acts.props(j.segments,s,pals.map(p=>p.localToWorld(V().set(0,.18,0))));
   const root=avatar.root,inv=root.matrixWorld.clone().invert();
   const h=head.getWorldQuaternion(q());
   if(last.head)record('headDegrees',h.angleTo(last.head)*180/Math.PI,t,act);last.head=h;
   for(const n of ['pack','cap']){
    if(!seg.gear?.startsWith(n)){delete last[n];continue;}
    const it=gear.item(n),mesh=it.source.visible?it.source:it.mesh;
    mesh.updateWorldMatrix(true,false);
    const count=mesh.geometry.attributes.position.count;
    const points=[];
    for(let i=0;i<count;i++){
     points.push(mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv));
    }
    if(seg.gear?.startsWith(n)&&last[n]?.length===points.length)for(let i=0;i<points.length;i++)record(n+'VertexJump',points[i].distanceTo(last[n][i]),t,act);
    last[n]=points;
   }
   if(gp?.reaches?.[0]?.weight>.999){
    const r=gp.reaches[0],p=pals[r.side==='L'?0:1].localToWorld(V().set(0,.28,-.005));
    record('gearGripTargetError',p.distanceTo(r.target),t,act);
   }
   for(const m of party.children.filter(o=>/^leave-lead-/.test(o.name))){
    const n=m.uuid;if(!m.visible){delete last[n];continue;}
    m.updateWorldMatrix(true,false);
    const p=V().set(-4,112,m.name.endsWith('0')?-16:16);
    // The rail loop's top is in the geometry's own coordinates.
    p.applyMatrix4(m.matrixWorld).applyMatrix4(inv);
    if(seg.act==='keys'){
      const side=m.name.endsWith('0')?0:1;
      assert.ok(p.clone().applyMatrix4(root.matrixWorld)
        .distanceTo(pals[side].localToWorld(V().set(0,.18,0)))<=2,'held loop leaves palm');
    }
    if(['take','clip','release','stow'].includes(seg.act)&&last[n])record(m.name+'Jump',p.distanceTo(last[n]),t,act);last[n]=p;
    const side=m.name.endsWith('0')?0:1;
    const take=j.segments.findIndex(v=>v.act==='take'),clip=j.segments.findIndex(v=>v.act==='clip'),release=j.segments.findIndex(v=>v.act==='release'),stow=j.segments.findIndex(v=>v.act==='stow');
    if((s.segment===take&&s.t>=.6)||(s.segment>take&&s.segment<clip)||(s.segment===clip&&s.t<.3)||(s.segment===release&&s.t>.75)||(s.segment>release&&s.segment<stow)||(s.segment===stow&&s.t<.72))record('leadGripError',p.clone().applyMatrix4(root.matrixWorld).distanceTo(pals[side].localToWorld(V().set(0,.18,0))),t,act);
   }
  }
 }
 const scale=60/fps;
 for(const n of ['leave-lead-0Jump','leave-lead-1Jump','packVertexJump'])
  assert.ok(worst[n]?.value<=5*scale,n+' '+JSON.stringify(worst[n]));
 assert.ok(worst.capVertexJump?.value<=3*scale,JSON.stringify(worst.capVertexJump));
 assert.ok(worst.headDegrees?.value<=6*scale,JSON.stringify(worst.headDegrees));
 assert.ok(worst.leadGripError?.value<=2,JSON.stringify(worst.leadGripError));
 assert.ok(worst.gearGripTargetError?.value<=3,JSON.stringify(worst.gearGripTargetError));
}

});

test('brief buckle reaches begin and end at rest',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async()=>{
  const {leashClipWeight}=await import('./journey_leash_turn.js');
  for(const type of ['leash-attach','leash-release']){
    assert.equal(leashClipWeight(type,0,true),0);
    assert.equal(leashClipWeight(type,1,true),0);
    assert.ok(leashClipWeight(type,.5,true)>.9);
  }
});
