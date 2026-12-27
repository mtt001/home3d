import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {gearState,createJourneyGear,GEAR_RACK} from './journey_gear.js';
import {furnitureHides} from './journey_aspect.js';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const make=(gear,brief)=>createJourney({route:{p:[[0,0],[1,0],[0,0]],total:2},
  toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave:{gear,brief}});
for(const brief of [false,true])test('gear follows the playhead in both directions, short='+brief,()=>{
  const j=make(true,brief),live=make(false,brief),acts=j.segments.filter(v=>v.gear);
  assert.deepEqual(acts.map(v=>v.gear),['packOn','capOn','capOff','packOff']);
  assert.ok(j.total-live.total<=10,'whole journey remains within ten seconds');
  const points=[0,...acts.flatMap(a=>[a.start,a.start+a.duration*.5,a.start+a.duration]),j.total];
  const state=t=>gearState(j.segments,j.seek(t));
  const forward=points.map(state);
  assert.deepEqual(points.slice().reverse().map(state).reverse(),forward,'dragging backward and replaying is deterministic');
  assert.deepEqual(state(0),{pack:false,cap:false});
  assert.deepEqual(state(acts[1].start+acts[1].duration),{pack:true,cap:true});
  assert.deepEqual(state(acts[3].start+acts[3].duration),{pack:false,cap:false});
  j.seek(acts[0].start+acts[0].duration*.5);
  assert.deepEqual(state(0),{pack:false,cap:false},'return to the living room resets the gear');
});

test('real rig, one visible copy, and support on the independent rack even with occluded views',{skip:!three},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T,avatar}=await load(),party=new T.Group(),gear=createJourneyGear({T,party,avatar});
  const j=make(true,false),model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
  const supports=Object.fromEntries(Object.entries(GEAR_RACK).map(([n,[x,y,z]])=>[n,{
    x0:x-(n==='pack'?37:23)/2,x1:x+(n==='pack'?37:23)/2,
    z0:z-(n==='pack'?48:29)/2,z1:z+(n==='pack'?48:29)/2,top:y
  }]));
  assert.ok(model.furniture.some(f=>f.id==='玄關-4'),'the cabinet remains in the model');
  function frame(t){
    const s=j.seek(t),state=gearState(j.segments,s),[x,,z]=s.position,yaw=-Math.PI/2;
    avatar.setGear(state);avatar.update({x,z,yaw,visible:true,dt:1/60});
    avatar.root.updateMatrixWorld(true);gear.render(j.segments,s,{x,z,yaw});
    for(const n of ['pack','cap']){
      const source=avatar.root.getObjectByName('hike-'+n),held=gear.item(n).mesh;
      assert.equal(Number(source.visible)+Number(held.visible),1,n+' has one visible instance');
    }
    return s;
  }
  for(const act of j.segments.filter(s=>s.gear)){
    for(let k=0;k<=Math.ceil(act.duration*60);k++){
      frame(Math.min(j.total,act.start+k/60));
    }
  }
  for(const t of [0,j.total]){
    frame(t);
    for(const n of ['pack','cap']){
      const m=gear.item(n).mesh,b=new T.Box3().setFromObject(m,true),sup=supports[n];
      assert.ok(Math.abs(b.min.y-sup.top)<=1,n+' touches support');
      assert.ok(b.min.x>=sup.x0-1&&b.max.x<=sup.x1+1&&b.min.z>=sup.z0-1&&b.max.z<=sup.z1+1,
        n+' footprint fits support '+JSON.stringify([b.min.toArray(),b.max.toArray(),sup]));
    }
  }
  const before=gear.item('pack').mesh.position.clone();
  furnitureHides([850,110,560],[885,0,579]); // Occlusion is a camera query, not a support or visibility switch.
  frame(j.total);
  assert.ok(before.distanceTo(gear.item('pack').mesh.position)<1e-6);
});

test('60 Hz full departure and return use the real rig and two dogs',{skip:!three},async()=>{
  const {run}=await import('../../tools/home_gear2_probe.mjs');
  const live=run(false),candidate=run(true),w=candidate.worst;
  assert.ok(candidate.duration-live.duration<=10);
  for(const n of ['palmr','palml'])assert.ok(w[n].value<=6,n+' '+w[n].value);
  for(const n of ['footr','footl'])assert.ok(w[n].value<=8,n+' '+w[n].value);
  assert.ok(w.yaw.value<=6);
  for(const n of ['maji','sarah','majiHead','sarahHead'])assert.ok(w[n].value<=live.worst[n].value,n+' '+w[n].value);
  assert.ok(w.grip.value<=2,'hand meets the grip '+w.grip.value);
});

test('returning midway through each dressing act retraces the same gear state',()=>{
  for(const index of [0,1,2,3]){
    const j=make(true,false),act=j.segments.filter(s=>s.gear)[index],at=act.start+act.duration*.5;
    // The two outbound acts and a later outdoor turn both use the same timeline.
    if(index<2){
      j.seek(at);assert.equal(j.returnHome(),true);
      for(let k=0;k<=Math.ceil(at*60);k++){
        const s=j.update(1/60),again=j.seek(s.time);
        assert.deepEqual(gearState(j.segments,s),gearState(j.segments,again));
      }
      assert.deepEqual(gearState(j.segments,j.seek(0)),{pack:false,cap:false});
    }else{
      const outdoor=j.segments.find(s=>s.type==='outdoor-route');
      j.seek(outdoor.start+outdoor.duration*.5);assert.equal(j.returnHome(),true);
      const off=j.segments.filter(s=>s.gear)[index],s=j.seek(off.start+off.duration*.5);
      const state=gearState(j.segments,s);
      assert.deepEqual(gearState(j.segments,j.seek(j.total)),{pack:false,cap:false});
      assert.deepEqual(gearState(j.segments,j.seek(s.time)),state);
    }
  }
});

test('gear tolerates a rig that finishes loading after the first frame',{skip:!three},async()=>{
  const {load}=await import('../../tools/motion_fixture.mjs');
  const {THREE:T}=await load(),{createAvatar}=await import('../avatar_rig.js');
  const party=new T.Group(),avatar=createAvatar({THREE:T,scene:party}),gear=createJourneyGear({T,party,avatar}),j=make(true,false);
  const s=j.seek(0),owner={x:740,z:350,yaw:0};
  gear.render(j.segments,s,owner);
  assert.equal(gear.item('cap'),undefined);
  const {fileURLToPath}=await import('node:url'),fetchBefore=globalThis.fetch;
  globalThis.fetch=async request=>{
    const url=typeof request==='string'?request:request.url;
    if(!url.startsWith('file:'))throw Error('Only local fixture assets are allowed');
    return new Response(readFileSync(fileURLToPath(url)));
  };
  try{await avatar.load();}finally{globalThis.fetch=fetchBefore;}
  avatar.setGear(gearState(j.segments,s));avatar.update({...owner,visible:true,dt:1/60});
  gear.render(j.segments,s,owner);
  assert.ok(gear.item('cap').mesh.visible&&gear.item('pack').mesh.visible);
});
