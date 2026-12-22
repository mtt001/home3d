import test from 'node:test';
import {journeyLiftState} from './journey_lift.js';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {lobbyDoorTarget} from './journey_colliders.js';
let lobby=false;
import {setLiftDoors,journeyCamera,frameEntryParty,inJourneyCabin,solidAt,segmentBlocked} from './journey_view.js';
import {clampTowerCamera,liftLobbyCamera} from './journey_indoor.js';
import {SOLIDS,CAR_SOLIDS,solidsAround,firstHit,smoothZone} from './journey_view.js';
import {createJourneyTransition} from './journey_transition.js';
import {STAIR_TRAIL,stairCameraPoint,frameStairParty,stairSectionView} from './journey_stairs.js';
import {createIndoorDogs} from './journey_indoor.js';
import {FADE_SOLID,HEAD_LIFT,segmentHitsBox} from './journey_occlusion.js';

// Steps the journey at fine time steps through the same camera pipeline the player uses
// (journeyCamera -> leash framing -> tower clamp -> transition ease) and checks every frame.
// Name of the first solid between a and b (ignoring solids that contain either end).
function solidAtFree(a,b,around,margin=6){
  // A 1F wall the owner is brushing past (within 8 cm) is not between camera and owner.
  const list=around.filter(s=>!solidAt(a,0,[s])&&!solidAt(b,FADE_SOLID.test(s.name)||/^stairwell wall/.test(s.name)?8:2,[s]));
  for(const s of list)if(firstHit(a,b,margin,[s])<1)return s;
  return null;
}
const ASPECT=1376/1032,HEAD=170,STEP=.05,DT=1/60;
export function runCameraSanity(access){
  const j=createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  let transition=createJourneyTransition();
  const placer=createIndoorDogs(),failures=[],soft=[],cuts=[],hist=[],fadedFrames=[];
  let prev=null,frames=0,lastSegment=-1,segmentStart=0;
  for(let time=0;time<=j.total;time+=STEP){
    j.seek(time);
    const s=j.sample(),heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const trail=s.type==='stairs'?stairCameraPoint(j,s):(s.type==='courtyard'||s.type==='management')?j.trail(170):null;
    const [x,y,z]=s.position;
    lobby=lobbyDoorTarget([s.position],prev,lobby);setLiftDoors(journeyLiftState(j.segments,s),lobby);
    // The stairs walk has its own still side view (journey_stair_view.test.mjs); the follow camera starts afresh after it.
    if(stairSectionView(j,s)){frames++;transition=createJourneyTransition();prev=null;hist.length=0;continue;}
    let view=journeyCamera(s.position,heading,'follow',s.type,trail,null);
    if(['leash-attach','leash-release'].includes(s.type))
      view=frameEntryParty(view,[s.position,[x-32,y,z+27],[x+32,y,z-27]]);
    const indoor=s.type!=='outdoor-route';
    if(indoor&&s.type==='stairs'){const dogs=placer.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});view=frameStairParty(view,[s.position,...dogs.map(d=>d.position)]);}else placer.reset();
    if(indoor&&s.type!=='stairs')view=clampTowerCamera(liftLobbyCamera(view,s.position,s.type),s.position);
    const eased=transition.update(view,{segment:s.segment,region:indoor?'indoor':'outdoor',dt:DT,seek:time===0});
    frames++;
    if(s.segment!==lastSegment){lastSegment=s.segment;segmentStart=time;}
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
    if(!(depth>20&&Math.abs(sx)<=1.03&&Math.abs(sy)<=1.03)){
      // While a stage camera glides in (first 0.8 s of a segment) the head may leave the frame for a moment (the aspect fit
      // and settle step of the player, tested in journey_aspects.test.mjs, hold it inside); later it never may.
      const text='head off screen ('+sx.toFixed(2)+','+sy.toFixed(2)+')';
      if(time-segmentStart<=.8&&Math.abs(sy)<1.3&&Math.abs(sx)<1)cuts.push({time,type:s.type,bad:'stage glide: '+text});else bad.push(text);
    }
    // Line of sight to the head (a wall or lintel between camera and owner hides the owner).
    const blocker=solidAtFree(eased.camera,[x,y+HEAD,z],around)||solidAtFree(eased.camera,[x,y+100,z],around);
    if(blocker){
      // Building walls fade at runtime (journey_occlusion walls, stairwell via setStairFade) while the camera ->
      // owner ray (the player's targets: owner at +105) crosses their registered box; such a frame is not hidden.
      const fadeable=FADE_SOLID.test(blocker.name)||/^stairwell wall/.test(blocker.name);
      const faded=fadeable&&[105,105+HEAD_LIFT].some(h=>segmentHitsBox(eased.camera,[x,y+h,z],blocker));
      if(faded)fadedFrames.push({time,type:s.type,bad:'faded '+blocker.name});
      else soft.push({time,type:s.type,bad:'owner hidden behind '+blocker.name});
    }
    // Camera smoothness: in the 4F flat/lobby and the stairwell the camera moves at most ~1.2 m per 0.1 s
    // of journey time, except for a deliberate cut at a stage change (first 0.8 s of a segment).
    hist.push(eased.camera);
    if(hist.length>2&&smoothZone(eased.target)){
      const jump=Math.hypot(...eased.camera.map((v,i)=>v-hist.at(-3)[i]));
      if(jump>125)(time-segmentStart<=.8?cuts:failures).push({time,type:s.type,bad:(time-segmentStart<=.8?'stage cut ':'camera jumped ')+(jump/100).toFixed(1)+' m in 0.1 s'});
    }
    prev=eased.camera;
    if(bad.length)failures.push({time,type:s.type,bad:bad.join('; ')});
  }
  return {failures,soft,frames,cuts,fadedFrames};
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
    const {failures,soft,frames,cuts,fadedFrames}=runCameraSanity(access);
    for(const r of ranges(fadedFrames))t.diagnostic(`${r.start.toFixed(2)}-${r.end.toFixed(2)}s ${r.type}: ${r.bad}`);
    for(const r of ranges(cuts))t.diagnostic(`${r.start.toFixed(2)}-${r.end.toFixed(2)}s ${r.type}: ${r.bad}`);
    // The 4C walls and the door lintel must never hide the owner (stairwell walls fade in the player).
    assert.deepEqual(ranges(soft).filter(r=>/4C/.test(r.bad)).map(r=>`${r.start.toFixed(2)}s ${r.bad}`),[]);
    // 1F: no wall may hide the owner unless it fades (the 4C rule above is stricter and has no fade at all).
    assert.deepEqual(ranges(soft).filter(r=>/1F room|lobby north|shaft|stairwell/.test(r.bad)).map(r=>`${r.start.toFixed(2)}s ${r.bad}`),[]);
    // Brief sight-line grazes (a wall edge or lintel between camera and head) are reported, not asserted.
    for(const r of ranges(soft))t.diagnostic(`${r.start.toFixed(2)}-${r.end.toFixed(2)}s ${r.type}: ${r.bad}`);
    assert.ok(frames>1500);
    const list=ranges(failures).map(r=>`${r.start.toFixed(2)}-${r.end.toFixed(2)}s ${r.type}: ${r.bad}`);
    assert.deepEqual(list,[]);
  });
test('solid registry covers the courtyard, gate, lobby, lift, 4C walls and stairwell',()=>{
  for(const name of ['guard house','guard awning','garden wall E','gate post N','lobby north wall W','shaft west N','car ceiling',
    '4C wall','4C door lintel','stairwell wall 3-S','stairwell wall 1-N'])
    assert.ok([...SOLIDS,...CAR_SOLIDS].some(s=>s.name===name),name);
});
test('4C walls come from model.json (read-only) and the front door has a lintel',()=>{
  const walls=SOLIDS.filter(s=>s.name==='4C wall');
  assert.equal(walls.length,30);
  assert.ok(walls.some(w=>w.lo[0]<952.7&&w.hi[0]>952.7&&w.lo[2]<562&&w.hi[2]>562),'front wall north of the door');
  const lintel=SOLIDS.find(s=>s.name==='4C door lintel'&&s.lo[0]<960&&s.hi[0]>945&&s.lo[2]<=562.7&&s.hi[2]>=641);
  assert.ok(lintel&&lintel.lo[1]===210);
});
