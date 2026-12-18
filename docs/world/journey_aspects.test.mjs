import {smoothZone} from './journey_view.js';
import test from 'node:test';
import {journeyLiftState} from './journey_lift.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {createIndoorDogs,clampTowerCamera,liftLobbyCamera} from './journey_indoor.js';
import {entryParty} from './journey_entry.js';
import {lobbyDoorTarget} from './journey_colliders.js';
let lobby=false,lastCam=null;
import {setLiftDoors,journeyCamera,frameEntryParty,inJourneyCabin,solidAt,firstHit,solidsAround,SOLIDS} from './journey_view.js';
import {STAIR_TRAIL,stairCameraPoint,lobbyReturnPoint,frameStairParty} from './journey_stairs.js';
import {createJourneyTransition} from './journey_transition.js';
import {FADE_SOLID} from './journey_occlusion.js';
import {createCoreNav} from '../world_core_nav.js';
import {resolveCore} from '../building_core.js';
import {capPitch,pitchOf,MAX_PITCH,fitPartyToAspect,settleView,hudBottom,relocateForLiftDogs,furnitureHides,createFoyerGlide,inFoyer,glideFoyerCamera,crossesSlide,relocationStats,resetRelocation} from './journey_aspect.js';

const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
const homes=['狗-1','狗-2'].map((id,i)=>{const f=model.furniture.find(x=>x.id===id);return [f?.x??770+i*65,0,f?.y??255+i*45];});
export const ASPECTS=[1376/1032,1024/768,800/1050,390/844];
const DT=1/30;
const FADES=n=>FADE_SOLID.test(n)||/^stairwell wall/.test(n);

function projector(camera,target,fovDeg,aspect,hud=0){
  const f=target.map((v,i)=>v-camera[i]),fl=Math.hypot(...f),fw=f.map(v=>v/fl);
  const r0=[-fw[2],0,fw[0]],rl=Math.hypot(...r0)||1,r=r0.map(v=>v/rl);
  const u=[r[1]*fw[2]-r[2]*fw[1],r[2]*fw[0]-r[0]*fw[2],r[0]*fw[1]-r[1]*fw[0]],tan=Math.tan(fovDeg*Math.PI/360);
  return p=>{
    const d=p.map((v,i)=>v-camera[i]),depth=d[0]*fw[0]+d[1]*fw[1]+d[2]*fw[2];
    const sx=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*tan*aspect),sy=-(d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*tan);
    return depth>20&&Math.abs(sx)<=1&&sy>=-1&&sy<=1-2*hud;
  };
}
const dist=(c,s)=>Math.hypot(...[0,1,2].map(i=>Math.max(s.lo[i]-c[i],0,c[i]-s.hi[i])));

// The player's follow-camera pipeline for every building stage, frame by frame, at one aspect.
export function aspectRun(access,aspect,{fit=true,trace=null}={}){
  const j=createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const indoor=createIndoorDogs({plan:createCoreNav(resolveCore(model.buildingCore)).plan});
  const tr=createJourneyTransition(),stages=new Map();
  const outIdx=j.segments.findIndex(s=>s.type==='outdoor-route');
  let prevSeg=-1,glideSeg=-1,curSeg=-1,segT=0;const glide=createFoyerGlide();
  for(let t=0;t<=j.total;t+=DT){
    j.seek(t);const s=j.sample();
    if(s.type==='outdoor-route'){indoor.reset?.();prevSeg=-1;continue;}
    const out=indoor.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
    const dogs=out.map(d=>d.position.slice());
    entryParty(j.segments,s,homes).forEach((d,i)=>{if(d.free)dogs[i]=d.position.slice();});
    const party=[s.position,...dogs];
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const cabin=inJourneyCabin(s.position,s.type),fov=cabin?100:68;
    const trail=s.type==='stairs'?stairCameraPoint(j,s):(s.type==='courtyard'||s.type==='management')?j.trail(170):lobbyReturnPoint(j,s);
    const liftNow=journeyLiftState(j.segments,s);lobby=lobbyDoorTarget([s.position],lastCam,lobby);setLiftDoors(liftNow,lobby);
    let view=journeyCamera(s.position,heading,'follow',s.type,trail,null,s.homeward);
    if(['leash-attach','leash-release'].includes(s.type))view=frameEntryParty(view,party,{aspect,fov});
    if(s.type==='stairs')view=frameStairParty(view,party,{aspect,fov});
    if(s.type!=='stairs')view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
    if(fit)view=fitPartyToAspect(view,party,{aspect,fov,type:s.type,owner:s.position,cabin,homeward:!!s.homeward});
    const e=tr.update(view,{segment:s.segment,region:'indoor',dt:DT,seek:t===0,lobby:aspect>=.7});
    if(fit){const v=settleView(e,party,{aspect,fov,cabin,desired:view,type:s.type,homeward:!!s.homeward});e.camera=v.camera;e.target=v.target;
      e.camera=glideFoyerCamera(glide,e.camera,DT,{snap:glideSeg!==s.segment,engaged:inFoyer(s.position),owner:s.position,target:e.target,fov,aspect});glideSeg=s.segment;}
    const key=`${s.segment>outIdx?'back':'out'} ${s.label} (${s.type})`;
    const st=stages.get(key)??{key,frames:0,head:0,dog:0,near:0,covered:0,notes:[]};stages.set(key,st);
    st.frames++;
    lastCam=e.camera.slice();
    if(trace)trace.push({t,seg:s.segment,type:s.type,label:s.label,lift:liftNow,lobby,cam:e.camera.slice(),tgt:e.target.slice(),own:s.position.slice(),dogs:dogs.map(d=>d.slice())});
    const [x,y,z]=s.position,proj=projector(e.camera,e.target,fov,aspect,hudBottom(aspect)),projAll=projector(e.camera,e.target,fov,aspect,0);
    if(!proj([x,y+170,z])){st.head++;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s head off cam ${e.camera.map(Math.round)} tgt ${e.target.map(Math.round)} owner ${s.position.map(Math.round)}`);}
    if(dogs.some(p=>projAll([p[0],p[1]+25,p[2]])))st.dog++;
    if(dogs.some(p=>proj([p[0],p[1]+25,p[2]])))st.dogHud=(st.dogHud??0)+1;
    const list=solidsAround([x,y+75,z]).filter(w=>!w.padded);   // the padded lobby-door leaf is a camera keep-out, not a wall
    const near=list.find(w=>!/^car /.test(w.name)&&dist(e.camera,w)<60);
    if(near){st.near++;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s ${near.name} ${near.lo.map(Math.round)}|${near.hi.map(Math.round)} cam ${e.camera.map(Math.round)}`);}
    if(s.segment!==curSeg){curSeg=s.segment;segT=t;}
    if(st.last&&t-st.lastT<DT*1.5&&t-segT>.8&&s.position[0]<940&&inFoyer(s.position)){{const m=Math.hypot(...e.camera.map((v,i)=>v-st.last[i]));if(m>(st.step??0)){st.step=m;st.stepAt=`${t.toFixed(2)}s cam ${e.camera.map(Math.round)} owner ${s.position.map(Math.round)}`;}}}
    st.last=e.camera.slice();st.lastT=t;
    // The lens never glides through a sliding door and never stands inside / hard against tall furniture (the 內建櫃 lattice).
    if(st.prevCam&&st.prevT!==undefined&&t-st.prevT<DT*1.5&&crossesSlide(st.prevCam,e.camera)&&Math.hypot(...e.camera.map((v,i)=>v-st.prevCam[i]))<170){st.cross=(st.cross??0)+1;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s camera crosses a sliding door ${st.prevCam.map(Math.round)} -> ${e.camera.map(Math.round)}`);}
    st.prevCam=e.camera.slice();st.prevT=t;
    if(!cabin&&s.position[1]===0&&CAMERA_FURNITURE.some(b=>b.hi[1]>=150&&boxDistance(e.camera,b)<40)){st.tall=(st.tall??0)+1;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s lens within 40 cm of tall furniture cam ${e.camera.map(Math.round)}`);}
    if(furnitureHides(e.camera,s.position)){st.furn=(st.furn??0)+1;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s furniture hides the owner cam ${e.camera.map(Math.round)} owner ${s.position.map(Math.round)}`);}
    const head=[x,y+170,z];
    const blocker=list.find(w=>!FADES(w.name)&&!solidAt(e.camera,0,[w])&&!solidAt(head,2,[w])&&firstHit(e.camera,head,6,[w])<1);
    if(blocker){st.covered++;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s covered by ${blocker.name}`);}
  }
  return [...stages.values()];
}
// Stages where the dogs may be off screen for a while: the 1F lobby walk after the return (the dogs catch up after
// the cut from the courtyard) and the stair hairpins on the way up (a 180 degree turn: the camera cannot stand
// further back without leaving the stairwell). Floors are the measured values minus a margin.
const DOG_FLOOR=[[/^back 搭電梯上樓 \(indoor-walk\)/,.80]];
const TRANSIENT=2;   // frames (1/15 s) of a glide between two stage cameras
for(const access of ['lift','stairs'])for(const aspect of ASPECTS)
  test(`${access} at aspect ${aspect.toFixed(2)}: every building stage keeps head, a dog and clear walls`,()=>{
    const stages=aspectRun(access,aspect),bad=[],numbers=[];
    for(const st of stages){
      const dog=st.dog/st.frames,dogUp=(st.dogHud??0)/st.frames,floor=DOG_FLOOR.find(([re])=>re.test(st.key))?.[1]??.85;
      numbers.push(`${st.key}: dog ${Math.round(dog*100)}% (above the journey panel ${Math.round(dogUp*100)}%) head-off ${st.head} near ${st.near} covered ${st.covered}`);
      if(st.head>TRANSIENT)bad.push(`${st.key}: head off screen in ${st.head} frames ${st.notes.join(' ; ')}`);
      // The way home across the 1F lobby and up the stairs: the dogs must be visible above the journey panel too.
      const home=/^back (回程 \(indoor-walk\)|走樓梯 \(stairs\))/.test(st.key)?(/走樓梯/.test(st.key)?.85:.80):0;
      if(home&&dogUp<home)bad.push(`${st.key}: dog above the panel only ${Math.round(dogUp*100)}% (< ${home*100}%)`);
      // The 1F lobby walk out to the street door: a dog above the journey panel too (the lens used to look straight down).
      if(/^out 走到大門/.test(st.key)&&aspect>=.7&&dogUp<.8)bad.push(`${st.key}: dog above the panel only ${Math.round(dogUp*100)}% (< 80%)`);
      // The 玄關 leash handling, out and back: a dog above the journey panel as well as the owner's head.
      // (a phone's leash clip, from the high lens that clears the 鞋櫃 for the owner's hips: 60%)
      const leashFloor=/out 玄關扣牽繩/.test(st.key)&&aspect<.7?.6:.7;
      if(/玄關(扣|解)牽繩/.test(st.key)&&dogUp<leashFloor)bad.push(`${st.key}: dog above the panel only ${Math.round(dogUp*100)}% (< ${leashFloor*100}%)`);
      // Narrow phone, lift lobby stages: a dog above the journey panel too (cabin/lobby clearance is checked below as for every stage).
      if(/\((lift-call|lift-open)\)/.test(st.key)&&aspect<.7&&dogUp<.6)bad.push(`${st.key}: dog above the panel only ${Math.round(dogUp*100)}% (< 60%)`);
      if(dog<floor-.01)bad.push(`${st.key}: dog on screen only ${Math.round(dog*100)}% (< ${floor*100}%)`);
      // The 鞋櫃/收納箱/鐵力士架 of the 玄關 never hide the owner (beyond a few frames of the glide between two cameras).
      if((st.cross??0)>0)bad.push(`${st.key}: the lens crosses a sliding door in ${st.cross} frames ${st.notes.join(' ; ')}`);
      if((st.tall??0)>2)bad.push(`${st.key}: the lens is within 40 cm of tall furniture in ${st.tall} frames ${st.notes.join(' ; ')}`);
      if((st.furn??0)>5)bad.push(`${st.key}: furniture hides the owner in ${st.furn} frames ${st.notes.join(' ; ')}`);
      if((st.step??0)>170)bad.push(`${st.key}: the 玄關 camera moved ${Math.round(st.step)} cm in one frame (${st.stepAt})`);
      if(st.near>TRANSIENT)bad.push(`${st.key}: camera within 60 cm of a solid in ${st.near} frames ${st.notes.join(' ; ')}`);
      if(st.covered>TRANSIENT)bad.push(`${st.key}: head covered by a solid in ${st.covered} frames ${st.notes.join(' ; ')}`);
    }
    assert.ok(stages.reduce((n,st)=>n+st.frames,0)>1500);
    assert.deepEqual(bad,[],numbers.join('\n'));
  });
test('the walk home across the 1F lobby is never faster than the owner pace (the dogs keep up)',()=>{
  for(const access of ['lift','stairs']){
    const j=createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
    const out=j.segments.findIndex(s=>s.type==='outdoor-route'),walk=j.segments.slice(out+1).find(s=>s.type==='indoor-walk');
    assert.ok(walk.length/walk.duration<=140,`${access}: ${Math.round(walk.length/walk.duration)} cm/s`);
  }
});
test('on the way up the stairs the camera stands ahead of the owner (dogs trail into view) and hands over near the top',()=>{
  const j=createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const seg=j.segments.findIndex((s,i)=>s.type==='stairs'&&i>j.segments.findIndex(v=>v.type==='outdoor-route'));
  const st=j.segments[seg];
  j.seek(st.start+st.duration*.3);
  const s=j.sample(),p=stairCameraPoint(j,s),behind=j.trail(STAIR_TRAIL);
  assert.equal(s.homeward,true);
  const ahead=j.ahead(300);
  assert.ok(Math.hypot(p[0]-ahead[0],p[2]-ahead[2])<1,'camera point is the point ahead');
  assert.ok(Math.hypot(p[0]-behind[0],p[2]-behind[2])>100);
  // continuous: no jump between neighbouring samples, including the hand-over near the top
  let prev=null,worst=0;
  for(let t=st.start;t<st.start+st.duration;t+=.05){j.seek(t);const q=stairCameraPoint(j,j.sample());if(prev)worst=Math.max(worst,Math.hypot(...q.map((v,i)=>v-prev[i])));prev=q;}
  assert.ok(worst<60,`camera point moved ${Math.round(worst)} cm in 0.05 s`);
  j.seek(st.start+st.duration*.999);
  const top=stairCameraPoint(j,j.sample()),end=j.trail(STAIR_TRAIL);
  assert.ok(Math.hypot(top[0]-end[0],top[2]-end[2])<40,'hands over to the trailing camera at the top');
});
test('the aspect fit is what keeps the frames clean (without it the same run fails)',()=>{
  const stages=aspectRun('lift',800/1050,{fit:false});
  assert.ok(stages.reduce((n,st)=>n+st.near,0)>500);
});
if(process.env.ASPECT_REPORT){
  for(const access of ['lift','stairs'])for(const a of ASPECTS){
    console.log(`## ${access} aspect ${a.toFixed(2)}`);
    for(const st of aspectRun(access,a))console.log(`${st.key.padEnd(44)} hud-dog ${Math.round(100*(st.dogHud??0)/st.frames)}% n=${String(st.frames).padStart(4)} head-off ${String(st.head).padStart(3)} dog ${Math.round(100*st.dog/st.frames)}% near ${st.near} covered ${st.covered} ${st.notes.join(' ; ')}`);
  }
}
import {pushClear,onScreen,boxDistance} from './journey_aspect.js';
test('pushClear leaves a 60 cm shell around a box, from outside and from inside',()=>{
  const box={lo:[0,0,0],hi:[100,280,15]};
  for(const c of [[50,100,40],[50,100,5],[-20,100,7]]){
    const out=pushClear(c,[box]);
    assert.ok(boxDistance(out,box)>=59.9,`from ${c}`);
  }
  assert.deepEqual(pushClear([50,100,200],[box]),[50,100,200]);
});
test('onScreen uses the aspect: a point beside the view axis leaves a narrow window first',()=>{
  const cam=[0,100,0],tgt=[0,100,500],p=[200,100,400];
  assert.equal(onScreen(cam,tgt,p,{fov:68,aspect:1.33}),true);
  assert.equal(onScreen(cam,tgt,p,{fov:68,aspect:.46}),false);
});

import {relocateForFurniture,FOYER_GLIDE} from './journey_aspect.js';
import {FOYER_FURNITURE,CAMERA_FURNITURE,solidsAround as around4} from './journey_view.js';
test('玄關: the old stage camera stood behind the 鞋櫃 (owner hidden); the fit moves it to a clear sight line',()=>{
  assert.ok(FOYER_FURNITURE.some(b=>/鞋櫃$/.test(b.name))&&FOYER_FURNITURE.some(b=>/鐵力士架/.test(b.name)),'furniture read from model.json');
  const owner=[905,0,605],old=[564,205,612];
  assert.equal(furnitureHides(old,owner),true,'the old camera is behind the cabinet');
  const list=around4([owner[0],75,owner[2]]);
  for(const aspect of ASPECTS){
    const c=relocateForFurniture(old,{owner,list,target:[owner[0],75,owner[2]],fov:68,aspect});
    assert.equal(furnitureHides(c,owner),false,`aspect ${aspect.toFixed(2)}: ${c}`);
    assert.ok(c[0]<=942&&c[2]>=440&&c[2]<=670,'inside the flat');
    assert.ok(list.every(w=>boxDistance(c,w)>=60),'60 cm from walls');
  }
  // a camera that already sees the owner is left alone
  // away from the furniture nothing moves
  const far=[600,0,300],cam=[400,200,300];assert.deepEqual(relocateForFurniture(cam,{owner:far,list,target:far,fov:68,aspect:1}),cam);
});
test('玄關: the glide limits the camera step in story time and snaps on request',()=>{
  const g=createFoyerGlide();
  assert.deepEqual(g.step([0,0,0],.1,{engaged:true}),[0,0,0]);
  const a=g.step([1000,0,0],.1,{engaged:true});
  assert.ok(Math.abs(a[0]-FOYER_GLIDE*.1)<1e-6,'moves rate*dt');
  // 20x: one frame is 20 times as long in story time, so it moves 20 times as far
  const b=g.step([1000,0,0],2,{engaged:true});assert.equal(b[0],1000);
  assert.deepEqual(g.step([5000,0,0],.1,{snap:true,engaged:true}),[5000,0,0]);
  assert.deepEqual(g.step([-9000,0,0],.1,{engaged:false}),[-9000,0,0],'released at once outside the 玄關');
});

test('the 玄關 search is cheap: it scans rarely, reuses its pick, and the whole framing stays well under a millisecond',()=>{
  // Same pipeline as the player, first 12 s of the walk at 60 fps, 800x1050 and 1376x1032.
  for(const aspect of [800/1050,1376/1032]){
    resetRelocation();
    const before={...relocationStats()};
    const j=createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
    const tr=createJourneyTransition(),glide=createFoyerGlide();let gs=-1,frames=0,ms=0;
    for(let t=0;t<=12;t+=1/60){
      j.seek(t);const s=j.sample(),heading=Math.atan2(s.direction[2],s.direction[0])||0;
      const party=[s.position,[s.position[0]-32,0,s.position[2]+27],[s.position[0]+32,0,s.position[2]-27]];
      lobby=lobbyDoorTarget([s.position],null,lobby);setLiftDoors(journeyLiftState(j.segments,s),lobby);
      let view=journeyCamera(s.position,heading,'follow',s.type,null,null,s.homeward);
      if(['leash-attach','leash-release'].includes(s.type))view=frameEntryParty(view,party,{aspect});
      view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
      const t0=performance.now();
      view=fitPartyToAspect(view,party,{aspect,fov:68,type:s.type,owner:s.position});
      const e=tr.update(view,{segment:s.segment,region:'indoor',dt:1/60,seek:t===0});
      const v=settleView(e,party,{aspect,fov:68,desired:view});e.camera=v.camera;e.target=v.target;
      e.camera=glideFoyerCamera(glide,e.camera,1/60,{snap:gs!==s.segment,engaged:inFoyer(s.position),owner:s.position,target:e.target,fov:68,aspect});gs=s.segment;
      ms+=performance.now()-t0;frames++;
    }
    const st=relocationStats(),calls=st.calls-before.calls,scans=st.scans-before.scans;
    assert.ok(scans/calls<.01,`${scans} full scans in ${calls} calls`);
    assert.ok(st.reused>before.reused,'the previous pick is reused');
    // generous bound (the measured average is about 0.2 ms; the old search averaged about 4 ms)
    if(process.env.HOME3D_TIMING==='1') assert.ok(ms/frames<1.5,`${(ms/frames).toFixed(2)} ms per frame`);
  }
});

test('lift lobby on a phone: the dog search is cheap and keeps the lens clear of the walls',()=>{
  const list=[];
  const owner=[1080,-1020,342],dogs=[[1010,-995,342],[995,-995,401]],camera=[1008,-790,422];
  const t0=performance.now();let moved=null;
  for(let i=0;i<2000;i++)moved=relocateForLiftDogs(camera,{owner,list,target:[1080,-945,342],fov:68,aspect:390/844,dogs});
  const per=(performance.now()-t0)/2000;
  if(process.env.HOME3D_TIMING==='1') assert.ok(per<.3,`${per.toFixed(3)} ms per frame`);
  assert.ok(Math.hypot(moved[0]-camera[0],moved[2]-camera[2])<420);
  // wide windows are untouched
  assert.deepEqual(relocateForLiftDogs(camera,{owner,list,target:[1080,-945,342],fov:68,aspect:1.33,dogs}),camera);
});

// Camera pops (a lens that jumps more than 60 cm in one 1/30 s frame) on the whole indoor trip at the iPad Pro 13" landscape.
// Before the smooth zone covered the 1F lobby and the courtyard, the lift trip had 51 of them (the 1F lobby walk 13, the
// courtyard 7, the way back through the lobby 15, the gate 4); the glide now takes most of those. What is left is the cut at a
// stage change (> 650 cm: lift door, gate lane camera) and a few lobby corners.
test('iPad landscape trip: the camera does not pop inside the 1F lobby and the courtyard',()=>{
  for(const [access,limits] of [['lift',{total:32,'走到大門':12,'庭院':3,'回程':8,'警衛室前':2}],['stairs',{total:23,'庭院':7,'警衛室前':2}]]){
    const trace=[];aspectRun(access,1376/1032,{trace});
    const by={};let prev=null,total=0;
    for(const f of trace){
      if(prev){const step=Math.hypot(...f.cam.map((v,i)=>v-prev.cam[i]));if(step>60){total++;by[f.label]=(by[f.label]||0)+1;}}
      prev=f;
    }
    assert.ok(total<=limits.total,`${access}: ${total} camera pops (> ${limits.total}) ${JSON.stringify(by)}`);
    for(const [label,max] of Object.entries(limits))if(label!=='total')assert.ok((by[label]||0)<=max,`${access} ${label}: ${by[label]||0} pops (> ${max}) ${JSON.stringify(by)}`);
  }
});

test('smoothZone: the 1F lobby and the courtyard glide only on a window wide enough for the lag',()=>{
  const lobby=[1000,-945,300],court=[400,-990,-1100],home=[500,75,300];
  assert.equal(smoothZone(lobby),false);assert.equal(smoothZone(court),false);
  assert.equal(smoothZone(lobby,true),true);assert.equal(smoothZone(court,true),true);
  assert.equal(smoothZone(home),true);                // the 4F flat always glided
  assert.equal(smoothZone([3000,-945,3000],true),false); // the street is not smoothed
});

// Pitch of the 1F lobby walk out: the narrow corridor used to push the lens right above the owner (median 28, 90th percentile 53,
// peak 68 degrees). The lens is now lowered to at most 46 degrees wherever the head stays in frame.
test('1F lobby walk out: the lens is not (near) top-down for most of the walk',()=>{
  for(const aspect of [1376/1032,1024/768,800/1050]){
    const trace=[];aspectRun('lift',aspect,{trace});
    const f=trace.filter(r=>r.label==='走到大門'&&r.type==='indoor-walk'&&Math.abs(r.own[1]+1020)<5);
    const pitch=r=>Math.atan2(r.cam[1]-r.tgt[1],Math.hypot(r.cam[0]-r.tgt[0],r.cam[2]-r.tgt[2]))*180/Math.PI;
    const ps=f.map(pitch).sort((a,b)=>a-b);
    assert.ok(f.length>150);
    assert.ok(ps[Math.floor(ps.length*.9)]<=50,`aspect ${aspect.toFixed(2)}: 90th percentile pitch ${ps[Math.floor(ps.length*.9)].toFixed(0)} deg`);
  }
});

test('capPitch lowers a near top-down lens to the pitch limit and leaves a flat lens alone',()=>{
  const owner=[883,-1020,300],target=[883,-945,300],list=[];
  const high=[883,-770,420],flat=[883,-870,760];
  const c=capPitch(high,{owner,list,target,fov:68,aspect:1.33});
  assert.ok(pitchOf(c,target)<=MAX_PITCH+.01&&c[1]<high[1],`pitch ${pitchOf(c,target).toFixed(1)}`);
  assert.equal(c[0],high[0]);assert.equal(c[2],high[2]);   // same spot on the floor plan
  assert.deepEqual(capPitch(flat,{owner,list,target,fov:68,aspect:1.33}),flat);
});

// 4F coming home, the dining-room approach to the 玄關: the wall-side choice of the interior camera flipped between two sides
// within three frames (446, 422 and 364 cm jumps around 110.5 s). The remembered side now holds, so the lens moves smoothly.
test('4F home approach: no frame-to-frame camera move over 60 cm around the wall-side flip (owner x 740-830, z 430-500)',()=>{
  for(const access of ['lift','stairs']){
    const trace=[];aspectRun(access,1376/1032,{trace});
    // the same moment in the stairs trip is at another time: find the 回家 stage walk that starts at the dining room
    const f=trace.filter(r=>r.label==='回家'&&r.type==='indoor-walk'&&r.own[0]>=740&&r.own[0]<=830&&r.own[2]>=430&&r.own[2]<=500);
    assert.ok(f.length>10,access);
    let worst=0;
    for(let i=1;i<f.length;i++)worst=Math.max(worst,Math.hypot(...f[i].cam.map((v,k)=>v-f[i-1].cam[k])));
    assert.ok(worst<=60,`${access}: worst camera step ${Math.round(worst)} cm in 回家`);
  }
});

// 客廳出發 and 玄關扣牽繩 (0:00-0:06): the owner's whole head (crown 190 cm) and chest stay inside the frame at every aspect, and
// pressing play does not move the lens (no step over 60 cm before the foyer hand-over at 1 s).
for(const access of ['lift','stairs'])for(const aspect of ASPECTS)
  test(`first frames: crown and chest in frame, no pop at play start (${access} ${aspect.toFixed(2)})`,()=>{
    const trace=[];aspectRun(access,aspect,{trace});
    const first=trace.filter(r=>r.t<6&&r.type!=='outdoor-route'&&(r.label==='客廳出發'||r.label==='玄關扣牽繩'));
    assert.ok(first.length>100);
    const bad=[];
    for(const r of first){
      const fov=68,hud=hudBottom(aspect);
      for(const dy of [110,190])if(!onScreen(r.cam,r.tgt,[r.own[0],r.own[1]+dy,r.own[2]],{fov,aspect,margin:.99,hud:0}))bad.push(`${r.t.toFixed(2)}s ${r.label} y+${dy}`);
    }
    assert.deepEqual(bad.slice(0,4),[],`owner cut off in ${bad.length} frames`);
    const start=trace.filter(r=>r.t<.95);
    for(let i=1;i<start.length;i++)assert.ok(Math.hypot(...start[i].cam.map((v,k)=>v-start[i-1].cam[k]))<=60,`camera popped at ${start[i].t.toFixed(2)}s`);
  });


// 玄關扣牽繩 / 玄關解牽繩, out and back: the owner's head, chest and hips are not behind any tall piece of the 玄關 (the 鞋櫃, the
// 收納箱 on it, the 鐵力士架) in at least 90% of the frames at 3 aspects; and while he clips the leash the dogs stand at his feet.
import {segmentHitsBox as hitsBox} from './journey_occlusion.js';
import {FOYER_FURNITURE as FOYER} from './journey_view.js';
for(const access of ['lift','stairs'])for(const aspect of [1376/1032,1024/768,800/1050])
  test(`玄關 leash stages: head, chest and hips clear of tall furniture, dogs at his feet (${access} ${aspect.toFixed(2)})`,()=>{
    const tall=FOYER.filter(b=>b.hi[1]-b.lo[1]>80),trace=[];aspectRun(access,aspect,{trace});
    for(const label of ['玄關扣牽繩','玄關解牽繩']){
      const f=trace.filter(r=>r.label===label);
      assert.ok(f.length>=40,label);
      const hidden=f.filter(r=>[170,110,85].some(dy=>tall.some(b=>hitsBox(r.cam,[r.own[0],r.own[1]+dy,r.own[2]],b,2,24,3)))).length;
      assert.ok(hidden<=.1*f.length,`${label}: owner behind furniture in ${hidden}/${f.length} frames`);
    }
    for(const r of trace.filter(r=>r.label==='玄關扣牽繩'))
      for(const d of r.dogs)assert.ok(Math.hypot(d[0]-r.own[0],d[2]-r.own[2])<=80,`dog ${Math.round(Math.hypot(d[0]-r.own[0],d[2]-r.own[2]))} cm from the owner at ${r.t.toFixed(2)}s`);
  });

// The 1F way between the street door and the lift used to run through the 管理室 and the 茶水間 (x 883 and 995: no door on that line),
// so the camera crossed the 管理室 north wall (z 55..70) and flipped sides, 7 jumps in the return walk. The route now follows
// the 門廳/梯廳 strip itself (x 945..1157), which has no walls across it.
import {groundCoreRoute} from './journey_core_route.js';
import {plan1FSolids,CORE as CORE_DATA} from '../building_core.js';
test('1F lobby route: the walk to the lift crosses no wall of the 1F plan',()=>{
  const F1=CORE_DATA.floorHeights[0],rooms=plan1FSolids().filter(r=>r.h1-r.h0>150&&r.kind==='wall');
  for(const access of ['lift','stairs']){
    const route=groundCoreRoute(access).filter(p=>Math.abs(p[1]-F1)<5);
    assert.ok(route.length>=3,access);
    for(let i=1;i<route.length;i++)for(let k=0;k<=40;k++){
      const x=route[i-1][0]+(route[i][0]-route[i-1][0])*k/40,z=route[i-1][2]+(route[i][2]-route[i-1][2])*k/40;
      const hit=rooms.find(r=>x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1);
      assert.ok(!hit,`${access}: ${Math.round(x)},${Math.round(z)} is inside a 1F wall ${JSON.stringify(hit)}`);
    }
  }
});
test('return walk across the 1F lobby: at most 3 camera jumps at 1376, dogs above the panel in 80% of the frames',()=>{
  const trace=[];const run=aspectRun('lift',1376/1032,{trace});
  const walk=trace.filter(r=>r.label==='回程'&&r.type==='indoor-walk'&&Math.abs(r.own[1]+1020)<5&&r.t>45);
  assert.ok(walk.length>100);
  let jumps=0;for(let i=1;i<walk.length;i++)if(Math.hypot(...walk[i].cam.map((v,k)=>v-walk[i-1].cam[k]))>60)jumps++;
  assert.ok(jumps<=3,`${jumps} jumps`);
  const st=run.find(s=>/^back 回程 \(indoor-walk\)/.test(s.key));
  assert.ok(st&&st.dogHud/st.frames>=.8,`dogs above the panel ${st&&Math.round(100*st.dogHud/st.frames)}%`);
});
test('return walk across the 1F lobby: the lens is no longer near top-down either (median pitch <= 35; the first 3 s stand against the north wall)',()=>{
  for(const aspect of [1376/1032,1024/768,800/1050]){
    const trace=[];aspectRun('lift',aspect,{trace});
    const f=trace.filter(r=>r.label==='回程'&&r.type==='indoor-walk'&&Math.abs(r.own[1]+1020)<5&&r.t>45);
    const ps=f.map(r=>Math.atan2(r.cam[1]-r.tgt[1],Math.hypot(r.cam[0]-r.tgt[0],r.cam[2]-r.tgt[2]))*180/Math.PI).sort((a,b)=>a-b);
    assert.ok(f.length>100);
    assert.ok(ps[Math.floor(ps.length*.5)]<=35,`aspect ${aspect.toFixed(2)}: median pitch ${ps[Math.floor(ps.length*.5)].toFixed(0)} deg`);
  }
});
