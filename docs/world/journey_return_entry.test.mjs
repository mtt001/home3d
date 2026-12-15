import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {createIndoorDogs} from './journey_indoor.js';
import {journeyCamera,frameEntryParty,firstHit,solidAt,SOLIDS} from './journey_view.js';
import {createJourneyTransition} from './journey_transition.js';

const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
// The 玄關 furniture that can stand between a dining-room camera and the owner (plan cm, centre x/y, size w x d x h).
const foyer=model.furniture.filter(f=>/^玄關-[245]$/.test(f.id)).map(f=>({name:f.name,lo:[f.x-f.w/2,f.id==='玄關-5'?105:0,f.y-f.d/2],hi:[f.x+f.w/2,(f.id==='玄關-5'?105:0)+f.h,f.y+f.d/2]}));   // the box stands on the cabinet
const DT=1/60,ASPECT=1376/1032,TAN=Math.tan(34*Math.PI/180);
const project=(cam,tgt,p)=>{
  const f=tgt.map((v,i)=>v-cam[i]),fl=Math.hypot(...f),fw=f.map(v=>v/fl);
  const r0=[-fw[2],0,fw[0]],rl=Math.hypot(...r0),r=r0.map(v=>v/rl);
  const u=[r[1]*fw[2]-r[2]*fw[1],r[2]*fw[0]-r[0]*fw[2],r[0]*fw[1]-r[1]*fw[0]];
  const d=p.map((v,i)=>v-cam[i]),depth=d[0]*fw[0]+d[1]*fw[1]+d[2]*fw[2];
  const sx=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*TAN*ASPECT),sy=-(d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*TAN);
  return depth>20&&Math.abs(sx)<=1&&Math.abs(sy)<=1;
};

test('coming home through the 4F door: owner head, a dog and the door are in frame, nothing solid in between',()=>{
  const j=createJourney({access:'stairs',route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const out=j.segments.findIndex(s=>s.type==='outdoor-route');
  const first=j.segments.findIndex((s,i)=>i>out&&s.type==='entry-open'),last=j.segments.findIndex((s,i)=>i>first&&s.type==='leash-release');
  const t0=j.segments[first-1].start,t1=j.segments[last].start+j.segments[last].duration;
  const dogs=createIndoorDogs(),tr=createJourneyTransition();
  const bad=[],stat={n:0,dogs:0,door:0};
  for(let t=t0;t<=t1;t+=DT){
    const s=j.seek(t),d=dogs.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
    assert.equal(s.homeward,true);
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    let v=journeyCamera(s.position,heading,'follow',s.type,null,null,s.homeward);
    const [x,y,z]=s.position;
    if(s.type==='leash-release')v=frameEntryParty(v,[s.position,[x-32,y,z+27],[x+32,y,z-27]]);
    const e=tr.update(v,{segment:s.segment,region:'indoor',dt:DT,seek:t===t0});
    stat.n++;
    const c=e.camera,head=[x,y+170,z],chest=[x,y+100,z];
    if(!project(c,e.target,head))bad.push(`${t.toFixed(2)}s head off screen`);
    if(!d.some(q=>project(c,e.target,[q.position[0],q.position[1]+25,q.position[2]])))stat.dogs++;
    if(project(c,e.target,[952.7,100,602]))stat.door++;
    const hit=solidAt(c,0)||[head,chest].map(p=>[...SOLIDS.filter(w=>!solidAt(p,0,[w])&&firstHit(c,p,4,[w])<1),...foyer.filter(f=>firstHit(c,p,4,[f])<1)][0]).find(Boolean);
    if(hit)bad.push(`${t.toFixed(2)}s ${s.type} blocked by ${hit.name} cam ${c.map(Math.round)} owner ${s.position.map(Math.round)}`);
  }
  assert.ok(stat.n>150);
  assert.deepEqual(bad.slice(0,5),[]);
  // Dogs: at least one in frame on 85% of the frames; the open door is in frame for most of the stage.
  assert.ok(stat.dogs/stat.n<.15,`no dog in ${stat.dogs}/${stat.n} frames`);
  assert.ok(stat.door/stat.n>.4,`door in frame ${stat.door}/${stat.n}`);
});
