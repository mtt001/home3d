import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {createIndoorDogs,clampTowerCamera,liftLobbyCamera} from './journey_indoor.js';
import {entryParty} from './journey_entry.js';
import {journeyCamera,frameEntryParty,inJourneyCabin,solidAt,firstHit,solidsAround,SOLIDS} from './journey_view.js';
import {STAIR_TRAIL,stairCameraPoint,lobbyReturnPoint,frameStairParty} from './journey_stairs.js';
import {createJourneyTransition} from './journey_transition.js';
import {FADE_SOLID} from './journey_occlusion.js';
import {createCoreNav} from '../world_core_nav.js';
import {resolveCore} from '../building_core.js';
import {fitPartyToAspect,settleView,hudBottom} from './journey_aspect.js';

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
export function aspectRun(access,aspect,{fit=true}={}){
  const j=createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const indoor=createIndoorDogs({plan:createCoreNav(resolveCore(model.buildingCore)).plan});
  const tr=createJourneyTransition(),stages=new Map();
  const outIdx=j.segments.findIndex(s=>s.type==='outdoor-route');
  let prevSeg=-1;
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
    let view=journeyCamera(s.position,heading,'follow',s.type,trail,null,s.homeward);
    if(['leash-attach','leash-release'].includes(s.type))view=frameEntryParty(view,party,{aspect,fov});
    if(s.type==='stairs')view=frameStairParty(view,party,{aspect,fov});
    if(s.type!=='stairs')view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
    if(fit)view=fitPartyToAspect(view,party,{aspect,fov,type:s.type,owner:s.position,cabin});
    const e=tr.update(view,{segment:s.segment,region:'indoor',dt:DT,seek:t===0});
    if(fit){const v=settleView(e,party,{aspect,fov,cabin});e.camera=v.camera;e.target=v.target;}
    const key=`${s.segment>outIdx?'back':'out'} ${s.label} (${s.type})`;
    const st=stages.get(key)??{key,frames:0,head:0,dog:0,near:0,covered:0,notes:[]};stages.set(key,st);
    st.frames++;
    const [x,y,z]=s.position,proj=projector(e.camera,e.target,fov,aspect,hudBottom(aspect)),projAll=projector(e.camera,e.target,fov,aspect,0);
    if(!proj([x,y+170,z])){st.head++;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s head off cam ${e.camera.map(Math.round)} tgt ${e.target.map(Math.round)} owner ${s.position.map(Math.round)}`);}
    if(dogs.some(p=>projAll([p[0],p[1]+25,p[2]])))st.dog++;
    if(dogs.some(p=>proj([p[0],p[1]+25,p[2]])))st.dogHud=(st.dogHud??0)+1;
    const list=solidsAround([x,y+75,z]);
    const near=list.find(w=>!/^car /.test(w.name)&&dist(e.camera,w)<60);
    if(near){st.near++;if(st.notes.length<3)st.notes.push(`${t.toFixed(1)}s ${near.name} ${near.lo.map(Math.round)}|${near.hi.map(Math.round)} cam ${e.camera.map(Math.round)}`);}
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
      if(dog<floor)bad.push(`${st.key}: dog on screen only ${Math.round(dog*100)}% (< ${floor*100}%)`);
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
