import test from 'node:test';
import assert from 'node:assert/strict';
import {createLeadView,frontageSight,leadClearance,planLead} from './journey_lead_view.js';
import {createJourneyGestures,touchFollowView} from './journey_touch.js';

const leg={length:32000,moveDuration:200,points:[[0,0,0],[32000,0,0]],lengths:[0,32000]};
const pose=t=>({position:[160*t,0,0],pathT:t/200});
const view=t=>({camera:[160*t-410,221,0],target:[160*t,75,0]});
test('8 s lead eases both ways on a straight road and returns to the same follow view',()=>{
  const lead=createLeadView(()=>true);
  let last=0,peak=0;
  for(let i=0;i<=240;i++){
    const time=40+i/30,c=lead.apply(view(time),leg,pose(time),0,true).camera;
    const angle=Math.atan2(-c[2],time*160-c[0]);
    if(i===120)assert.ok(c[0]>time*160+200);
    if(i===0||i===240)assert.deepEqual(c,view(time).camera);
    peak=Math.max(peak,Math.abs(angle-last)*30);last=angle;
  }
  assert.ok(peak<1.45);
  assert.equal(planLead(leg,1,()=>true).start,90);
});
test('reject turns, stops and obstructions anywhere along either sweep',()=>{
  assert.equal(planLead(leg,0,()=>false),null);
  assert.equal(planLead({...leg,stops:[{distance:6400,end:9500}]},0,()=>true),null);
  const zigzag={...leg,points:[[0,0,0],[7000,0,0],[7000,0,1200],[32000,0,1200]],lengths:[0,7000,8200,32000]};
  assert.equal(planLead(zigzag,0,()=>true),null);
  const side=planLead(leg,0,(x,z,a,b)=>b<=0);
  assert.ok(side.angle>0);
  const blocked=frontageSight([{c:[100,150,0],s:[30,300,300],yaw:.1}]);
  assert.ok(blocked(0,0,310,0,0));
  assert.ok(!blocked(0,0,0,310,0));
  for(const kind of ['lane_wall','tree','lamp_post','bamboo']){
    const index={each(x,z,r,f){f({x:1,z:0,r:.3,kind});}};
    const clear=leadClearance(index,p=>p.map(a=>a/100),()=>false,()=>0);
    assert.ok(!clear(0,0,310,0));assert.ok(clear(0,0,0,310));
  }
});
test('pointer down takes the active view before drag, and a second finger does not repeat it',()=>{
  const lead=createLeadView(()=>true);
  const g=createJourneyGestures(null,()=>lead.take());
  const v=lead.apply(view(44),leg,pose(44),0,true);
  g.down(1,0,0,1);g.down(2,80,0,2);
  assert.equal(g.touching,true);
  const manual=touchFollowView(lead.apply(view(44),leg,pose(44),0,false),g.view());
  assert.ok(Math.hypot(...manual.camera.map((x,i)=>x-v.camera[i]))<1e-6);
  lead.release();g.resetOrbit();
  assert.deepEqual(lead.apply(view(45),leg,pose(45),0,true),view(45));
});
