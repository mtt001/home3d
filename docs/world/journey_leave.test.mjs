import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {entryDoorAmount,entryDoorIntervals,entryParty} from './journey_entry.js';
import {leaveParty,leaveDoor,departureEnd,doorHandle} from './journey_leave.js';

const make=leave=>createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave});
const homes=[[770,0,255],[835,0,300]],HINGE=[953,641];
const acts=j=>j.segments.filter(s=>s.act).map(s=>s.act);
const amountAt=(j,s,iv)=>leaveDoor(j.segments,s)??entryDoorAmount({...s,entryDoors:iv});
const toLeaf=([x,z],amount)=>{
  const a=amount*Math.PI/2,dx=-Math.sin(a)*74,dz=-Math.cos(a)*74;
  const t=Math.max(0,Math.min(1,((x-HINGE[0])*dx+(z-HINGE[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-HINGE[0]-dx*t,z-HINGE[1]-dz*t);
};

test('out in a natural order and back in reverse, within 20 s; the short one drops the extras',()=>{
  const full=make({brief:false}),brief=make({brief:true});
  assert.deepEqual(acts(full),['call','take','clip','keys','open','wait','shut','enter','close','release','keysBack']);
  assert.deepEqual(acts(brief),['call','take','clip','open','shut','enter','close','release']);
  assert.ok(departureEnd(full.segments)>12&&departureEnd(full.segments)<=20);
  assert.ok(departureEnd(brief.segments)<=10);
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
for(const brief of [false,true])test((brief?'short':'full')+': neither he nor a loose-placed dog is in the door leaf, and both are through before it shuts',()=>{
  const j=make({brief}),iv=entryDoorIntervals(j.segments);
  const spans=[[0,departureEnd(j.segments)],[j.segments.find(s=>s.act==='enter').start,j.total]];
  for(const [from,to] of spans)for(let t=from;t<to;t+=1/30){
    const s=j.seek(t),amount=amountAt(j,s,iv),where=(j.segments[s.segment].act??s.type)+' '+t.toFixed(2);
    assert.ok(toLeaf([s.position[0],s.position[2]],amount)>=17,'owner '+where);
    for(const d of leaveParty(j.segments,s,homes)??entryParty(j.segments,s,homes))
      if(d.position&&d.free)assert.ok(toLeaf([d.position[0],d.position[2]],amount)>=14,'dog '+where);
  }
  const shut=j.segments.find(s=>s.act==='shut');
  for(const d of leaveParty(j.segments,j.seek(shut.start),homes))assert.ok(d.position[0]>953+20,'dog outside');
  const close=j.segments.find(s=>s.act==='close');
  for(const d of leaveParty(j.segments,j.seek(close.start),homes))assert.ok(d.position[0]<953-20,'dog inside');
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
