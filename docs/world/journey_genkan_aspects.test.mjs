import test from 'node:test';
import {journeyLiftState} from './journey_lift.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {createIndoorDogs,clampTowerCamera,liftLobbyCamera} from './journey_indoor.js';
import {entryParty} from './journey_entry.js';
import {lobbyDoorTarget} from './journey_colliders.js';
let lobby=false;
import {setLiftDoors,journeyCamera,frameEntryParty,firstHit,solidAt,SOLIDS} from './journey_view.js';
import {createJourneyTransition} from './journey_transition.js';

const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
const homes=['狗-1','狗-2'].map((id,i)=>{const f=model.furniture.find(x=>x.id===id);return [f?.x??770+i*65,0,f?.y??255+i*45];});
// 玄關 furniture (the white box stands on the cabinet), as extra camera obstacles.
const foyer=model.furniture.filter(f=>/^玄關-[245]$/.test(f.id)).map(f=>{const b=f.id==='玄關-5'?105:0;
  return {name:f.name,lo:[f.x-f.w/2,b,f.y-f.d/2],hi:[f.x+f.w/2,b+f.h,f.y+f.d/2]};});
const DT=1/30,VFOV=68,TAN=Math.tan(VFOV*Math.PI/360);
export const ASPECTS=[1376/1032,1024/768,800/1050,390/844];
const project=(cam,tgt,p,aspect)=>{
  const f=tgt.map((v,i)=>v-cam[i]),fl=Math.hypot(...f),fw=f.map(v=>v/fl);
  const r0=[-fw[2],0,fw[0]],rl=Math.hypot(...r0),r=r0.map(v=>v/rl);
  const u=[r[1]*fw[2]-r[2]*fw[1],r[2]*fw[0]-r[0]*fw[2],r[0]*fw[1]-r[1]*fw[0]];
  const d=p.map((v,i)=>v-cam[i]),depth=d[0]*fw[0]+d[1]*fw[1]+d[2]*fw[2];
  const sx=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*TAN*aspect),sy=-(d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*TAN);
  return depth>20&&Math.abs(sx)<=1&&Math.abs(sy)<=1;
};
// The player's camera pipeline for the leash and 玄關 stages, frame by frame.
export function genkanFrames(aspect,way){
  const j=createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const out=j.segments.findIndex(s=>s.type==='outdoor-route');
  const idx=way==='out'?[j.segments.findIndex(s=>s.type==='leash-attach'),j.segments.findIndex(s=>s.type==='entry-close')]:
    [j.segments.findIndex((s,i)=>i>out&&s.type==='entry-open')-1,j.segments.findIndex((s,i)=>i>out&&s.type==='leash-release')];
  const t0=j.segments[idx[0]].start,t1=j.segments[idx[1]].start+j.segments[idx[1]].duration;
  const dogs=createIndoorDogs(),tr=createJourneyTransition(),frames=[];
  for(let t=t0;t<=t1;t+=DT){
    const s=j.seek(t);dogs.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
    const entry=entryParty(j.segments,s,homes),free=entry.map(d=>d.free);
    const dogPos=entry.map((d,i)=>d.free?d.position:dogs.step({segments:j.segments,sample:s,trail:j.trail,dt:0})[i].position);
    const [x,y,z]=s.position,heading=Math.atan2(s.direction[2],s.direction[0])||0;
    lobby=lobbyDoorTarget([s.position],null,lobby);setLiftDoors(journeyLiftState(j.segments,s),lobby);
    let view=journeyCamera(s.position,heading,'follow',s.type,null,null,s.homeward);
    if(['leash-attach','leash-release'].includes(s.type))view=frameEntryParty(view,[s.position,...dogPos],{aspect,fov:VFOV});
    view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
    const e=tr.update(view,{segment:s.segment,region:'indoor',dt:DT,seek:t===t0});
    if(!(s.position[0]>=820&&s.position[0]<=915&&s.position[2]>=480&&s.position[2]<=700))continue;   // the 玄關 itself (leash stages stand at x 905; further east the existing stage glide to the landing camera takes over)
    frames.push({t,type:s.type,owner:s.position,dogs:dogPos,camera:e.camera,target:e.target});
  }
  return frames;
}
for(const aspect of ASPECTS)for(const way of ['out','return'])
  test(`玄關 ${way} at aspect ${aspect.toFixed(2)}: head and a dog in frame, no solid near the camera or over the owner`,()=>{
    const bad=[];let dogMiss=0,n=0;
    for(const f of genkanFrames(aspect,way)){
      n++;const [x,y,z]=f.owner,c=f.camera;
      if(!project(c,f.target,[x,y+170,z],aspect))bad.push(`${f.t.toFixed(2)}s ${f.type} head off screen`);
      if(!f.dogs.some(p=>project(c,f.target,[p[0],p[1]+25,p[2]],aspect)))dogMiss++;
      const near=[...SOLIDS,...foyer].find(s=>Math.hypot(...[0,1,2].map(i=>Math.max(s.lo[i]-c[i],0,c[i]-s.hi[i])))<60);
      if(near)bad.push(`${f.t.toFixed(2)}s ${f.type} camera within 60 cm of ${near.name} ${near.lo}-${near.hi} cam ${c.map(Math.round)}`);
      // Walls and doors must never hide the owner; low furniture fades at runtime (journey_occlusion), so it only
      // must not cover the head.
      for(const [p,list] of [[[x,y+170,z],[...SOLIDS,...foyer]],[[x,y+100,z],SOLIDS]]){
        const hit=list.find(w=>!solidAt(p,0,[w])&&firstHit(c,p,4,[w])<1);
        if(hit){bad.push(`${f.t.toFixed(2)}s ${f.type} ${hit.name} between camera and owner`);break;}
      }
    }
    assert.ok(n>60);
    assert.deepEqual(bad.slice(0,6),[]);
    assert.ok(dogMiss/n<.15,`no dog in frame in ${dogMiss}/${n} frames`);
  });
