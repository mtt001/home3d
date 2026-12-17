// HOME3D-TRANSITION: the walk's indoor <-> outdoor seams (1F lobby door, front gate, street edge), out and back.
// Simulates the journey timeline through the player's follow-camera pipeline (as journey_player.js) at the iPad
// aspect, 60 fps, 1x, and checks camera continuity, no curtain flash, eased lens/light cross-fades and that the
// outdoor layers are built before the courtyard phase begins.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {journeyLiftState} from './journey_lift.js';
import {createIndoorDogs,clampTowerCamera,liftLobbyCamera} from './journey_indoor.js';
import {entryParty} from './journey_entry.js';
import {lobbyDoorTarget} from './journey_colliders.js';
import {setLiftDoors,journeyCamera,frameEntryParty,inJourneyCabin,solidAt} from './journey_view.js';
import {stairCameraPoint,lobbyReturnPoint,frameStairParty} from './journey_stairs.js';
import {createJourneyTransition} from './journey_transition.js';
import {fitPartyToAspect,settleView,createFoyerGlide,inFoyer,glideFoyerCamera} from './journey_aspect.js';
import {createCoreNav} from '../world_core_nav.js';
import {resolveCore,CORE} from '../building_core.js';
import {World} from './world.js';
import {onGroundFloor,outdoorAmount,createSeamFade,createSeamSmoother,preloadPhase,preloadOutdoor,OUTDOOR_LAYERS,SEAM_FADE,SEAM_HOLD,hardSolids,PRELOAD_WARM_MS,PRELOAD_FINISH_MS} from './journey_seam.js';

const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
const homes=['狗-1','狗-2'].map((id,i)=>{const f=model.furniture.find(x=>x.id===id);return [f?.x??770+i*65,0,f?.y??255+i*45];});
const ASPECT=1376/1032,DT=1/60;
// Max camera step in one 60 fps frame at 1x on the 1F seams and the first/last seconds outdoors (cm).
export const MAX_STEP=150;
// A short street loop that starts at the gate exit (scene cm = world m x 100; ground at the 1F grade).
const GRADE=CORE.entrance.grade/100;
const ROUTE={p:[[-2.54,-11.15],[-9,-11.6],[-9,-20],[-3,-20],[-2.54,-11.15]],total:30};
function makeJourney(access){
  return createJourney({access,route:ROUTE,toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>GRADE});
}
// One run of the timeline. Returns per-frame records {t,type,label,back,cam,opacity,seam} where seam is the zone tag.
const runs=new Map();
export function seamTimeline(access,{seams=true,speed=1}={}){
  const key=access+seams+speed;
  if(!runs.has(key))runs.set(key,runTimeline(access,seams,speed));
  return runs.get(key);
}
function runTimeline(access,seams,speed){
  const j=makeJourney(access);
  const indoor=createIndoorDogs({plan:createCoreNav(resolveCore(model.buildingCore)).plan});
  const tr=createJourneyTransition(),glide=createFoyerGlide(),smoother=createSeamSmoother();
  const out=j.segments.findIndex(s=>s.type==='outdoor-route'),outSeg=j.segments[out];
  let glideSeg=-1,lobby=false,lastCam=null;const frames=[];
  for(let t=0;t<=j.total;t+=DT*speed){
    j.seek(t);const s=j.sample();
    const back=s.segment>out,outdoors=s.type==='outdoor-route';
    // Outdoors only the first and last 4 s (the seams) matter here.
    if(outdoors&&t>outSeg.start+4&&t<outSeg.start+outSeg.duration-4){indoor.reset?.();continue;}
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    let party=[s.position];
    const cabin=inJourneyCabin(s.position,s.type),fov=cabin?100:68;
    let view;
    if(outdoors){
      view=journeyCamera(s.position,heading,'follow',s.type,null,null);
    }else{
      const o=indoor.step({segments:j.segments,sample:s,trail:j.trail,dt:DT*speed});
      const dogs=o.map(d=>d.position.slice());entryParty(j.segments,s,homes).forEach((d,i)=>{if(d.free)dogs[i]=d.position.slice();});
      party=[s.position,...dogs];
      const trail=s.type==='stairs'?stairCameraPoint(j,s):(s.type==='courtyard'||s.type==='management')?j.trail(170):lobbyReturnPoint(j,s);
      lobby=lobbyDoorTarget([s.position],lastCam,lobby);setLiftDoors(journeyLiftState(j.segments,s),lobby);
      view=journeyCamera(s.position,heading,'follow',s.type,trail,null,s.homeward);
      if(['leash-attach','leash-release'].includes(s.type))view=frameEntryParty(view,party,{aspect:ASPECT,fov});
      if(s.type==='stairs')view=frameStairParty(view,party,{aspect:ASPECT,fov});
      else view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
      view=fitPartyToAspect(view,party,{aspect:ASPECT,fov,type:s.type,owner:s.position,cabin,homeward:!!s.homeward});
    }
    const ground1F=seams&&onGroundFloor(s.position,s.type);
    const e=tr.update(view,{segment:s.segment,region:outdoors?'outdoor':'indoor',dt:DT,seek:t===0,lobby:true,restage:ground1F,pace:speed});
    if(!outdoors){
      const v=settleView(e,party,{aspect:ASPECT,fov,cabin,desired:view,type:s.type,homeward:!!s.homeward});e.camera=v.camera;e.target=v.target;
      e.camera=glideFoyerCamera(glide,e.camera,DT*speed,{snap:glideSeg!==s.segment,engaged:inFoyer(s.position),owner:s.position,target:e.target,fov,aspect:ASPECT});glideSeg=s.segment;
    }else glideSeg=-1;
    if(seams)e.camera=smoother.step(e.camera,s.position,DT,{active:ground1F,snap:t===0,pace:speed});
    lastCam=e.camera.slice();
    // Seam zone: the 1F ground level from the lift/stair foot to the gate, and the first/last seconds outdoors.
    const seam=onGroundFloor(s.position,s.type)||outdoors;
    const wall=solidAt(e.camera,0,hardSolids(e.target).filter(w=>!w.padded))?.name??null;
    frames.push({t,type:s.type,label:s.label,back,cam:e.camera.slice(),tgt:e.target.slice(),owner:s.position.slice(),fov,wall,opacity:e.opacity,seam,outdoor:outdoorAmount(s.position,s.type),segment:s.segment});
  }
  return {frames,journey:j};
}
export function steps(frames){
  const out=[];
  for(let i=1;i<frames.length;i++){
    const a=frames[i-1],b=frames[i];
    if(b.t-a.t>(b.t-a.t>0?Math.max(DT*1.5,(frames[1].t-frames[0].t)*1.5):0))continue;   // skipped middle of the street loop
    out.push({t:b.t,type:b.type,label:b.label,back:b.back,seam:a.seam&&b.seam,step:Math.hypot(...b.cam.map((v,k)=>v-a.cam[k]))});
  }
  return out;
}
function headOnScreen({cam,tgt,owner,fov}){
  const f=tgt.map((v,i)=>v-cam[i]),fl=Math.hypot(...f),fw=f.map(v=>v/fl);
  const r0=[-fw[2],0,fw[0]],rl=Math.hypot(...r0)||1,r=r0.map(v=>v/rl);
  const u=[r[1]*fw[2]-r[2]*fw[1],r[2]*fw[0]-r[0]*fw[2],r[0]*fw[1]-r[1]*fw[0]],tan=Math.tan(fov*Math.PI/360);
  const d=[owner[0]-cam[0],owner[1]+170-cam[1],owner[2]-cam[2]],depth=d[0]*fw[0]+d[1]*fw[1]+d[2]*fw[2];
  const sx=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*tan*ASPECT),sy=-(d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*tan);
  return depth>20&&Math.abs(sx)<=1&&Math.abs(sy)<=1;
}
const worst=list=>list.reduce((m,s)=>s.step>m.step?s:m,{step:0});
const fmt=s=>`${(s.step/100).toFixed(2)} m at ${s.t.toFixed(2)}s ${s.back?'back':'out'} ${s.label} (${s.type})`;

for(const access of ['lift','stairs']){
  test(`${access}: the 1F lobby door, courtyard, gate and street edge never jump the camera (out and back)`,t=>{
    const before=worst(steps(seamTimeline(access,{seams:false}).frames).filter(s=>s.seam));
    const {frames}=seamTimeline(access);
    const seam=steps(frames).filter(s=>s.seam),after=worst(seam);
    t.diagnostic(`max seam step before ${fmt(before)}; after ${fmt(after)}`);
    // Fast playback is reported, not asserted (at 5x/20x the party itself moves 11/45 cm per frame).
    for(const speed of [5,20]){
      const fast=steps(seamTimeline(access,{speed}).frames).filter(s=>s.seam&&s.step>MAX_STEP);
      t.diagnostic(`${speed}x: ${fast.length} seam frames above ${MAX_STEP} cm${fast.length?': '+fast.map(fmt).join(' | '):''}`);
    }
    assert.ok(seam.length>2000,'seam frames '+seam.length);
    const bad=seam.filter(s=>s.step>MAX_STEP).map(fmt);
    assert.deepEqual(bad,[]);
    // Both seams are crossed on both legs.
    for(const leg of [false,true])for(const type of ['courtyard','management','gate'])
      assert.ok(frames.some(f=>f.back===leg&&f.type===type),`${leg?'back':'out'} ${type}`);
    assert.ok(frames.some(f=>f.type==='outdoor-route'));
  });
  test(`${access}: on the seams the owner's head stays on screen and the lens never stands inside a wall`,t=>{
    const share=frames=>{
      const seam=frames.filter(f=>f.seam&&f.type!=='outdoor-route');let seen=0,run=0,longest=0;const inside=[];
      for(const f of seam){if(headOnScreen(f)){seen++;run=0;}else longest=Math.max(longest,++run);if(f.wall)inside.push(`${f.t.toFixed(2)}s ${f.wall}`);}
      return {share:seen/seam.length,inside,longest};
    };
    const before=share(seamTimeline(access,{seams:false}).frames),after=share(seamTimeline(access).frames);
    t.diagnostic(`head on screen before ${(before.share*100).toFixed(1)}%, after ${(after.share*100).toFixed(1)}% (longest gap ${after.longest} frames)`);
    // A seam ease may take the head out of frame for a moment (as a stage glide does), never for more than 0.25 s.
    assert.ok(after.share>=.97,`${(after.share*100).toFixed(1)}%`);
    assert.ok(after.longest<=15,`head off screen for ${after.longest} frames in a row`);
    assert.deepEqual(after.inside,[]);
  });
  test(`${access}: crossing indoor <-> outdoor needs no dark curtain (no fade flash)`,()=>{
    const {frames}=seamTimeline(access);
    const flashes=frames.filter(f=>f.t>.1&&f.opacity>0).map(f=>`${f.t.toFixed(2)}s ${f.type} ${f.opacity.toFixed(2)}`);
    assert.deepEqual(flashes.slice(0,5),[]);
  });
  test(`${access}: the indoor/outdoor light weight flips once each way, at the lobby door`,()=>{
    const {frames}=seamTimeline(access);
    const flips=[];
    for(let i=1;i<frames.length;i++)if(frames[i].outdoor!==frames[i-1].outdoor)flips.push(`${frames[i].back?'back':'out'} ${frames[i].type} ${frames[i].outdoor}`);
    assert.equal(flips.length,2,flips.join(' | '));
    assert.match(flips[0],/^out courtyard 1$/);
    assert.match(flips[1],/^back indoor-walk 0$/);
  });
}

test('seam fade: a lens or light change eases over ~0.8 s, monotone, no frame jump',()=>{
  const f=createSeamFade();
  assert.equal(f.step(68,DT),68);
  const values=[];
  for(let i=0;i<70;i++)values.push(f.step(58,DT));
  assert.ok(values[0]<68&&values[0]>67.5,'first frame barely moves '+values[0]);
  for(let i=1;i<values.length;i++)assert.ok(values[i]<=values[i-1]+1e-9);
  const done=values.findIndex(v=>v===58);
  assert.ok(Math.abs(done*DT-SEAM_FADE)<.05,'ends after '+(done*DT).toFixed(2)+' s');
  assert.ok(Math.max(...values.slice(1).map((v,i)=>values[i]-v))<10*1.5*DT/SEAM_FADE+1e-9);
  assert.equal(f.step(100,DT,true),100,'snap on seek');
});

// A World with the outdoor layers, each a few tiles near the tower; every build costs `cost` ms of a fake clock.
function fakeWorld(cost=4){
  let clock=0,builds=0;
  const world=new World({root:{add(){},remove(){}},context:{}});
  for(const id of OUTDOOR_LAYERS)world.addLayer({id,lazy:['lanes','park','landmarks'].includes(id),minDist:0,maxDist:120,
    region:[0,1,2,3].map(k=>({key:id+k,bounds:[k*20-30,-30,k*20-10,10]})),
    build(){clock+=cost;builds++;return {visible:true};},dispose(){}});
  world.active=true;
  return {world,now:()=>clock,get builds(){return builds;}};
}
for(const access of ['lift','stairs'])for(const speed of [1,20])
  test(`${access} at ${speed}x: the outdoor layers are built before the courtyard phase begins (slow device, no streaming)`,()=>{
    const j=makeJourney(access),fw=fakeWorld();
    const update=(x,z,budgetMs)=>fw.world.update(x,z,{budgetMs,now:fw.now});
    let warmFrames=0,missingAtCourt=null,phases=new Set();
    for(let t=0;t<=j.total;t+=DT*speed){
      j.seek(t);const s=j.sample(),phase=preloadPhase(j.segments,s);phases.add(phase);
      // Nothing is preloaded in the 4F flat (its frames stay free), only on the way down.
      if(s.position[1]===0&&!['lift-call','lift-open','lift-close','stairs','indoor-walk'].includes(s.type))assert.equal(phase,'none');
      if(phase!=='none')warmFrames++;
      preloadOutdoor(fw.world,phase,0,0,update);
      if(s.type==='courtyard'){missingAtCourt=fw.world.pending(0,0,OUTDOOR_LAYERS);break;}
    }
    assert.equal(missingAtCourt,0);
    assert.ok(phases.has('warm')||speed>1,'warm phase used at 1x');
    assert.ok(phases.has('finish'));
    assert.equal(fw.builds,OUTDOOR_LAYERS.length*4);
    assert.ok(warmFrames>0);
  });
test('World.pending counts only missing wanted tiles of the named layers',()=>{
  const fw=fakeWorld();
  assert.equal(fw.world.pending(0,0,OUTDOOR_LAYERS),OUTDOOR_LAYERS.length*4);
  assert.equal(fw.world.pending(0,0,['terrain']),4);
  fw.world.update(0,0,{budgetMs:Infinity,now:fw.now});
  assert.equal(fw.world.pending(0,0,OUTDOOR_LAYERS),0);
  assert.equal(fw.world.pending(0,0,['no-such-layer']),0);
});
test('seam smoother: a 2 m flip is spread over frames; a cut through a wall passes',()=>{
  const m=createSeamSmoother(),tgt=[500,-990,-800];
  m.step([500,-860,-1100],tgt,DT);
  const c=m.step([700,-860,-1100],tgt,DT);
  assert.ok(Math.hypot(c[0]-500,c[2]+1100)<=10+1e-6,'capped at 600 cm/s');
  // The 1F lobby north wall stands between the courtyard and the lobby west of the door.
  const w=createSeamSmoother(),inLobby=[980,-860,-200],court=[980,-860,-600],tg=[980,-990,-400];
  w.step(court,tg,DT);
  // A one-frame flip to the far side of the wall and back is not shown.
  assert.deepEqual(w.step(inLobby,tg,DT),court);
  assert.deepEqual(w.step(court,tg,DT),court);
  // A lasting move through the wall cuts once after SEAM_HOLD.
  let last;for(let i=0;i<Math.ceil(SEAM_HOLD/DT)+1;i++)last=w.step(inLobby,tg,DT);
  assert.deepEqual(last,inLobby);
});
test('seam smoother lets a lens far from the owner through (a seek glide is not crawled)',()=>{
  const m=createSeamSmoother(),owner=[0,-1065,-1100];
  m.step([-25000,-500,-4000],owner,DT);
  const c=m.step([-20000,-600,-3800],owner,DT);
  assert.deepEqual(c,[-20000,-600,-3800]);
});

// The player's per-frame streaming: the preload (when it runs a 'finish' frame) replaces the world's own refresh.
const STREAM_MS=6;
function frameCost(fw,j,t,refresh){
  j.seek(t);const s=j.sample(),t0=fw.now();
  const update=(x,z,budgetMs)=>fw.world.update(x,z,{budgetMs,now:fw.now});
  if(!preloadOutdoor(fw.world,preloadPhase(j.segments,s),0,0,update)&&refresh)update(0,0,STREAM_MS);
  return {ms:fw.now()-t0,sample:s};
}
for(const access of ['lift','stairs'])for(const into of ['courtyard','management','gate','outdoor-route'])
  test(`${access}: a seek or cold start straight into the ${into} streams the outdoor layers within budget, no freeze`,()=>{
    const j=makeJourney(access),cost=1.5,fw=fakeWorld(cost);
    const seg=j.segments.find(s=>s.type===into);
    let worst=0,frames=0;
    for(let t=seg.start+.01;fw.world.pending(0,0,OUTDOOR_LAYERS)&&frames<200;t+=DT,frames++){
      const {ms}=frameCost(fw,j,Math.min(t,seg.start+seg.duration*.9),true);
      worst=Math.max(worst,ms);
    }
    assert.equal(fw.world.pending(0,0,OUTDOOR_LAYERS),0,'still missing after '+frames+' frames');
    // A frame may overrun its budget by at most the one tile it started (World.update builds at least one per call).
    assert.ok(worst<=Math.max(STREAM_MS,PRELOAD_FINISH_MS)+cost+1e-9,'worst frame '+worst+' ms');
    assert.ok(frames<=Math.ceil(OUTDOOR_LAYERS.length*4*cost/STREAM_MS)+2,'frames '+frames);
  });
test('preload frames stay within the budget: warm adds at most 3 ms to streaming, finish replaces it (<= 6 ms)',()=>{
  assert.ok(PRELOAD_WARM_MS<=3&&PRELOAD_FINISH_MS<=6);
  for(const access of ['lift','stairs']){
    const j=makeJourney(access),cost=1.5,fw=fakeWorld(cost);
    const court=j.segments.find(s=>s.type==='courtyard');
    let worst=0;
    for(let t=0;t<court.start;t+=DT){
      const s=(j.seek(t),j.sample()),phase=preloadPhase(j.segments,s);
      const {ms}=frameCost(fw,j,t,false);
      const cap=(phase==='finish'?PRELOAD_FINISH_MS:PRELOAD_WARM_MS)+cost;
      if(phase!=='none')worst=Math.max(worst,ms-cap);
    }
    assert.ok(worst<=1e-9,'over budget by '+worst+' ms');
    assert.equal(fw.world.pending(0,0,OUTDOOR_LAYERS),0,access+': built before the courtyard');
  }
});
test('preload is a no-op against an older world module (no pending / preloadArea)',()=>{
  assert.equal(preloadOutdoor({},'finish',0,0,()=>{throw Error('called');}),false);
  assert.equal(preloadOutdoor(null,'finish',0,0,()=>{}),false);
  const fw=fakeWorld();
  assert.equal(preloadOutdoor(fw.world,'finish',0,0,undefined),false);
});
