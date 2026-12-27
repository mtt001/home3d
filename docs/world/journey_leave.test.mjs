import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {entryDoorAmount,entryDoorIntervals,entryParty} from './journey_entry.js';
import {leaveParty,leaveDoor,departureEnd,doorHandle,shoeAct,shoesOn} from './journey_leave.js';
import {createLeaveActs,leaveView} from './journey_leave_act.js';
const noThree=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

const make=leave=>createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave});
const homes=[[770,0,255],[835,0,300]],HINGE=[953,641];
const acts=j=>j.segments.filter(s=>s.act).map(s=>s.act);
const amountAt=(j,s,iv)=>leaveDoor(j.segments,s)??entryDoorAmount({...s,entryDoors:iv});
// Distance to the leaf from a point, and from a dog: 59 long and 24 wide, lying along its heading.
const toLeaf=([x,z],amount)=>{
  const a=amount*Math.PI/2,dx=-Math.sin(a)*74,dz=-Math.cos(a)*74;
  const t=Math.max(0,Math.min(1,((x-HINGE[0])*dx+(z-HINGE[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-HINGE[0]-dx*t,z-HINGE[1]-dz*t);
};
const dogClear=([x,z],[hx,hz],amount)=>{
  let near=Infinity;
  for(let k=-17.5;k<=17.5;k+=2.5)near=Math.min(near,toLeaf([x+hx*k,z+hz*k],amount)-12);
  return near;
};
test('out in a natural order and back in reverse, within 20 s; the short one drops the extras',()=>{
  const full=make({brief:false}),brief=make({brief:true});
  assert.deepEqual(acts(full),['call','packOn','capOn','take','clip','keys','open','wait','shut','enter','close','release','keysBack','capOff','packOff']);
  assert.deepEqual(acts(brief),['call','packOn','capOn','take','clip','open','shut','enter','close','release','capOff','packOff']);
  assert.ok(departureEnd(full.segments)>12&&departureEnd(full.segments)<=20);
  assert.ok(departureEnd(brief.segments)<=14);
  assert.equal(full.segments[0].act,'call','something starts at once');
  assert.ok(full.segments[0].duration<=1);
});
test('without `leave` the walk is as it was',()=>{
  const j=make();
  assert.deepEqual(acts(j),[]);
  assert.equal(departureEnd(j.segments),0);
  assert.equal(leaveParty(j.segments,j.seek(1),homes),null);
  assert.equal(leaveDoor(j.segments,j.seek(1)),null);
});
for(const brief of [false,true])test((brief?'short':'full')+': the leaf clears him and the whole of each dog, and both are through before it shuts',()=>{
  const j=make({brief}),iv=entryDoorIntervals(j.segments);
  const spans=[[0,departureEnd(j.segments)],[j.segments.find(s=>s.act==='enter').start,j.total]];
  const last=[],head=[[1,0],[1,0]];
  for(const [from,to] of spans)for(let t=from;t<to;t+=1/60){
    const s=j.seek(t),amount=amountAt(j,s,iv),where=(j.segments[s.segment].act??s.type)+' '+t.toFixed(2);
    assert.ok(toLeaf([s.position[0],s.position[2]],amount)>=20,'owner '+where);
    (leaveParty(j.segments,s,homes)??entryParty(j.segments,s,homes)).forEach((d,i)=>{
      if(!d.position||!d.free)return;
      const q=[d.position[0],d.position[2]];
      if(last[i]){const dx=q[0]-last[i][0],dz=q[1]-last[i][1],l=Math.hypot(dx,dz);if(l>.05&&l<10)head[i]=[dx/l,dz/l];}
      last[i]=q;
      assert.ok(dogClear(q,head[i],amount)>=3,'dog '+i+' '+where);
    });
  }
  const shut=j.segments.find(s=>s.act==='shut');
  for(const d of leaveParty(j.segments,j.seek(shut.start),homes))assert.ok(d.position[0]>953+20,'dog outside');
  const close=j.segments.find(s=>s.act==='close');
  for(const d of leaveParty(j.segments,j.seek(close.start),homes))assert.ok(d.position[0]<953-20,'dog inside');
});
for(const brief of [false,true])test((brief?'short':'full')+': a hand on the lever is within 1 cm, going out and coming home',{skip:noThree},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE,avatar,bone}=await load(),palm=bone('palmr');
  const j=make({brief}),iv=entryDoorIntervals(j.segments),acts=createLeaveActs({T:THREE,cx:0,cy:0}),held={};
  const spans=[[0,departureEnd(j.segments)],[j.segments.find(s=>s.leaveBack).start,j.total]];
  for(const [from,to] of spans){
    let yaw=0;
    for(let t=from;t<to;t+=1/60){
      const s=j.seek(t),g=j.segments[s.segment],[x,,z]=s.position,ahead=j.seek(Math.min(to,t+.15)).position;
      j.seek(t);
      const goal=g.face?Math.atan2(g.face[0]-x,-(g.face[1]-z)):Math.hypot(ahead[0]-x,ahead[2]-z)>.5?Math.atan2(ahead[0]-x,-(ahead[2]-z)):yaw;
      yaw+=Math.atan2(Math.sin(goal-yaw),Math.cos(goal-yaw))*14/60;
      const play=acts.pose(j.segments,s,{x,z,yaw});
      avatar.root.position.y=0;
      avatar.update({visible:true,x,z,yaw,dt:1/60,walking:s.moving,walkDistance:s.walkDistance,time:t,play});
      avatar.root.position.y=0;avatar.root.updateMatrixWorld(true);
      const r=play?.reaches[0];
      if(!['open','shut','enter','close'].includes(g.act)||!r||r.weight<.999)continue;
      held[g.act]=(held[g.act]??0)+1;
      const off=palm.localToWorld(new THREE.Vector3(0,.36,-.03)).distanceTo(r.target);
      assert.ok(off<=1,g.act+' '+t.toFixed(2)+': '+off.toFixed(1)+' cm');
    }
  }
  assert.deepEqual(Object.keys(held),['open','shut','enter','close']);
  for(const [name,frames] of Object.entries(held))assert.ok(frames>=8,name+' is really held: '+frames);
});
for(const brief of [false,true])test((brief?'short':'full')+': slippers become shoes only under a close cut, and back again coming home',()=>{
  const j=make({brief}),changes=[];
  let was=shoesOn(j.segments,j.seek(0));
  assert.equal(was,false,'he starts in his slippers');
  for(let t=0;t<=j.total;t+=1/30){
    const s=j.seek(t),on=shoesOn(j.segments,s);
    if(on!==was)changes.push([s.segment,leaveView(j.segments,s)]);
    was=on;
  }
  assert.deepEqual(changes.map(c=>c[0]),[shoeAct(j.segments),shoeAct(j.segments,true)]);
  for(const [,view] of changes){assert.equal(view.cut,true);assert.ok(view.target[1]>100,'framed above his knees');}
  assert.equal(was,false);
});
test('the dogs sit by the open door until he says, and no placed dog ever jumps',()=>{
  const j=make({brief:false}),wait=j.segments.find(s=>s.act==='wait');
  assert.ok(leaveParty(j.segments,j.seek(wait.start+wait.duration*.3),homes).every(d=>d.sit&&d.free));
  let last=null;
  for(let t=0;t<departureEnd(j.segments);t+=1/60){
    const s=j.seek(t),dogs=leaveParty(j.segments,s,homes);
    dogs?.forEach((d,i)=>{
      if(d.position&&last?.[i]?.position)
        assert.ok(Math.hypot(d.position[0]-last[i].position[0],d.position[2]-last[i].position[2])<8,'jump at '+t.toFixed(2));
    });
    last=dogs;
  }
});
test('略過 goes to the landing with the leads on',()=>{
  const j=make({brief:false}),s=j.seek(departureEnd(j.segments));
  assert.ok(s.position[0]>1000);
  assert.ok((leaveParty(j.segments,s,homes)??entryParty(j.segments,s,homes)).every(d=>d.leash===1&&!d.free));
});
test('回家 from inside runs the same acts backwards to the living room',()=>{
  const j=make({brief:false}),keys=j.segments.find(s=>s.act==='keys');
  j.seek(keys.start+.5);j.setSpeed(1);j.play();
  assert.equal(j.returnHome(),true);
  for(let i=0;i<400&&!j.sample().finished;i++)j.update(.1);
  assert.equal(j.sample().time,0);
});
test('the lever follows the leaf',()=>{
  assert.deepEqual(doorHandle(0).map(Math.round),[949,85,577]);
  assert.deepEqual(doorHandle(1).map(Math.round),[889,85,645]);
});
