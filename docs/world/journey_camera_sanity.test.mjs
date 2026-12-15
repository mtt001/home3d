import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {journeyCamera,frameEntryParty,inJourneyCabin,solidAt,segmentBlocked} from './journey_view.js';
import {clampTowerCamera,liftLobbyCamera} from './journey_indoor.js';
import {SOLIDS,CAR_SOLIDS,solidsAround,firstHit} from './journey_view.js';
import {createJourneyTransition} from './journey_transition.js';

// Steps the journey at fine time steps through the same camera pipeline the player uses
// (journeyCamera -> leash framing -> tower clamp -> transition ease) and checks every frame.
// Name of the first solid between a and b (ignoring solids that contain either end).
function solidAtFree(a,b,around,margin=6){
  const list=around.filter(s=>!solidAt(a,0,[s])&&!solidAt(b,2,[s]));
  for(const s of list)if(firstHit(a,b,margin,[s])<1)return s.name;
  return null;
}
const ASPECT=1376/1032,HEAD=170,STEP=.05,DT=1/60;
export function runCameraSanity(access){
  const j=createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const transition=createJourneyTransition(),failures=[],soft=[];
  let prev=null,frames=0;
  for(let time=0;time<=j.total;time+=STEP){
    j.seek(time);
    const s=j.sample(),heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const trail=s.type==='stairs'?j.trail(220):(s.type==='courtyard'||s.type==='management')?j.trail(170):null;
    const [x,y,z]=s.position;
    let view=journeyCamera(s.position,heading,'follow',s.type,trail,null);
    if(['leash-attach','leash-release'].includes(s.type))
      view=frameEntryParty(view,[s.position,[x-32,y,z+27],[x+32,y,z-27]]);
    const indoor=s.type!=='outdoor-route';
    if(indoor&&s.type!=='stairs')view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
    const eased=transition.update(view,{segment:s.segment,region:indoor?'indoor':'outdoor',dt:DT,seek:time===0});
    frames++;
    if(s.type==='outdoor-route'){prev=null;continue;}
    const bad=[];
    const around=solidsAround([x,y+75,z]);
    const hit=solidAt(eased.camera,0,around);
    if(hit)bad.push('camera inside '+hit.name);
    if(prev&&Math.hypot(...eased.camera.map((v,i)=>v-prev[i]))<80&&segmentBlocked(prev,eased.camera,0,around))
      bad.push('eased through a wall');
    // Head on screen (vertical fov 68 degrees, 100 inside the lift car, as in the player).
    const fov=(inJourneyCabin(s.position,s.type)?100:68)*Math.PI/180,tan=Math.tan(fov/2);
    const f=eased.target.map((v,i)=>v-eased.camera[i]),fl=Math.hypot(...f);
    const fwd=f.map(v=>v/fl),right=[-fwd[2],0,fwd[0]],rl=Math.hypot(...right)||1;
    const r=right.map(v=>v/rl),u=[r[1]*fwd[2]-r[2]*fwd[1],r[2]*fwd[0]-r[0]*fwd[2],r[0]*fwd[1]-r[1]*fwd[0]];
    const d=[x,y+HEAD,z].map((v,i)=>v-eased.camera[i]);
    const depth=d[0]*fwd[0]+d[1]*fwd[1]+d[2]*fwd[2];
    const sx=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*tan*ASPECT),sy=-(d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*tan);
    if(!(depth>20&&Math.abs(sx)<=1&&Math.abs(sy)<=1))bad.push('head off screen ('+sx.toFixed(2)+','+sy.toFixed(2)+')');
    // Line of sight to the head (a wall or lintel between camera and owner hides the owner).
    const blocker=solidAtFree(eased.camera,[x,y+HEAD,z],around)||solidAtFree(eased.camera,[x,y+100,z],around);
    if(blocker)soft.push({time,type:s.type,bad:'owner hidden behind '+blocker});
    prev=eased.camera;
    if(bad.length)failures.push({time,type:s.type,bad:bad.join('; ')});
  }
  return {failures,soft,frames};
}
// Collapse failing frames into time ranges per reason.
export function ranges(failures){
  const out=[];
  for(const f of failures){
    const last=out.at(-1);
    if(last&&last.bad===f.bad&&f.time-last.end<STEP*1.5+1e-9)last.end=f.time;
    else out.push({start:f.time,end:f.time,type:f.type,bad:f.bad});
  }
  return out;
}
for(const access of ['lift','stairs'])
  test('camera sanity: '+access+' mode, outbound and return',t=>{
    const {failures,soft,frames}=runCameraSanity(access);
    // Brief sight-line grazes (a wall edge or lintel between camera and head) are reported, not asserted.
    for(const r of ranges(soft))t.diagnostic(`${r.start.toFixed(2)}-${r.end.toFixed(2)}s ${r.type}: ${r.bad}`);
    assert.ok(frames>1500);
    const list=ranges(failures).map(r=>`${r.start.toFixed(2)}-${r.end.toFixed(2)}s ${r.type}: ${r.bad}`);
    assert.deepEqual(list,[]);
  });
test('solid registry covers the courtyard, gate, lobby and lift',()=>{
  for(const name of ['planter','bench','walkway roof','office','gate post N','lobby north wall W','shaft west N','car ceiling'])
    assert.ok([...SOLIDS,...CAR_SOLIDS].some(s=>s.name===name),name);
});
