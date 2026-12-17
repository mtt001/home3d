// Indoor <-> outdoor seams of the walk (HOME3D-TRANSITION): the 1F lobby door and the front gate.
// Pure helpers, no THREE, no per-frame allocation in the hot paths.
import {CORE,CORE_WAYPOINTS} from '../building_core.js';
import {segmentBlocked,solidAt,solidsAround} from './journey_view.js';

// On the 1F seams a lens gliding past a slim post (pergola, gate pier: <= 20 cm) is not a wall: the post's faces are
// culled from inside, so a frame or two through it is not seen. Walls still force a door path or a cut.
const slim=s=>/post/.test(s.name)&&Math.max(s.hi[0]-s.lo[0],s.hi[2]-s.lo[2])<=20;
const hardCache=new WeakMap();
export function hardSolids(target,restage=true){
  const list=solidsAround(target);
  if(!restage)return list;
  let hard=hardCache.get(list);
  if(!hard){hard=list.filter(s=>!slim(s));hardCache.set(list,hard);}
  return hard;
}
// Seconds (real time) for the light and lens cross-fades at a seam.
export const SEAM_FADE=.8;
const smooth=t=>t*t*(3-2*t);

// The party is outside the building once the owner is south of the 1F lobby door (courtyard, gate, street).
export function outdoorAmount([x,y,z],type){
  if(type==='outdoor-route')return 1;
  if(y>CORE.floorHeights[0]+20||y<CORE.entrance.grade-60)return 0;
  return z<CORE.entrance.north?1:0;
}
// The 1F ground level (lobby, courtyard, gate) and the first/last 12 m of street outside the gate (where the lens hands
// over from the gate camera): stage cameras change here, so a sudden goal change eases instead of cutting
// (journey_transition.js restage) and the seam smoother below guards every frame.
export const GATE_REACH=1200;
export function onGroundFloor([x,y,z],type){
  if(type==='outdoor-route'){const g=CORE_WAYPOINTS.frontGate;return Math.hypot(x-g[0],z-g[2])<GATE_REACH;}
  return type!=='lift'&&y<=CORE.floorHeights[0]+30&&y>=CORE.entrance.grade-60;
}

// A value that follows its goal over SEAM_FADE seconds of real time (smoothstep), restarting from where it is
// whenever the goal changes; snap jumps straight to the goal (seek, first frame).
export function createSeamFade(duration=SEAM_FADE){
  let value=null,from=0,goal=0,t=1;
  return {
    step(next,dt,snap=false){
      if(value===null||snap){value=goal=next;t=1;return value;}
      if(next!==goal){from=value;goal=next;t=0;}
      if(t<1){t=Math.min(1,t+Math.max(0,Math.min(.1,dt||0))/duration);value=from+(goal-from)*smooth(t);}
      return value;
    },
    get value(){return value??0;},
    reset(){value=null;}
  };
}

// Outdoor layers that must be built before the party steps into the courtyard (the lobby's glass door shows them).
export const OUTDOOR_LAYERS=Object.freeze(['terrain','roads','buildings','trees','home-courtyard','home-gate','home-shopfront',
  'streetscape','lanes','park','landmarks']);
// Outbound, from the moment the party starts down (lift call / stairs) until the street: the outdoor layers are built
// ahead of the courtyard. 'warm' adds PRELOAD_WARM_MS on top of the world's own ~6 ms streaming per frame; 'finish'
// (the 1F lobby walk, and any outbound courtyard/gate frame still missing tiles, e.g. after a seek or a cold start)
// builds up to PRELOAD_FINISH_MS per frame and replaces that frame's normal streaming, so no frame ever freezes;
// it keeps re-filling over the following frames.
export const PRELOAD_WARM_MS=3,PRELOAD_FINISH_MS=6;
export function preloadPhase(segments,sample){
  const out=segments.findIndex(s=>s.type==='outdoor-route');
  if(out<0||sample.segment>=out)return 'none';
  const court=segments.findIndex(s=>s.type==='courtyard');
  const down=segments.findIndex(s=>s.type==='lift-call'||s.type==='stairs');
  if(court<0||down<0||sample.segment<down)return 'none';
  return sample.segment>=court-1?'finish':'warm';
}
// One frame of the preload: world is a World (world.js); x,z the stream centre (world metres) the player uses;
// update(x,z,budgetMs) builds. Returns true when this frame's streaming was done here (the caller then skips its
// own refresh). Guarded against an older cached world module without pending().
export function preloadOutdoor(world,phase,x,z,update){
  if(phase==='none'||typeof world?.pending!=='function'||typeof update!=='function')return false;
  if(!world.pending(x,z,OUTDOOR_LAYERS))return false;
  update(x,z,phase==='finish'?PRELOAD_FINISH_MS:PRELOAD_WARM_MS);
  return phase==='finish';
}

// Last guard of the 1F seams: the lens may follow the look-at point plus SEAM_SPEED cm/s of its own (real time).
// A larger step (a stage camera flipping between two spots, a lens sliding past an open door leaf) is spread over
// the next frames instead of jumping. A step through a wall (a deliberate cut) waits SEAM_HOLD s: a stage camera that
// flips to the far side of a wall and back (courtyard candidates) never shows; one that stays there cuts once.
// A seek passes unchanged.
export const SEAM_SPEED=600,SEAM_HOLD=.15,SEAM_REACH=1500;
// anchor: the owner's position (the look-at point itself may re-aim in one frame); pace: playback speed (up to 4x
// faster catch-up and a shorter hold on a fast walk).
export function createSeamSmoother(){
  const cam=[0,0,0],last=[0,0,0],out=[0,0,0];let have=false,hold=0;
  const keep=c=>{for(let i=0;i<3;i++)cam[i]=c[i];hold=0;return c;};
  return {
    step(camera,anchor,dt,{active=true,snap=false,pace=1}={}){
      const rate=Math.min(4,Math.max(1,pace)),step=Math.max(1/240,Math.min(.1,dt||0))*rate;
      const follow=have?Math.hypot(anchor[0]-last[0],anchor[1]-last[1],anchor[2]-last[2]):0;
      for(let i=0;i<3;i++){out[i]=anchor[i]-last[i];last[i]=anchor[i];}
      // A lens far from the owner (a seek's glide, a zoomed-out view) is not a seam step: pass it.
      if(!have||snap||!active||Math.hypot(cam[0]-anchor[0],cam[2]-anchor[2])>SEAM_REACH){have=true;return keep(camera);}
      const want=Math.hypot(camera[0]-cam[0],camera[1]-cam[1],camera[2]-cam[2]);
      const cap=follow+SEAM_SPEED*step;
      if(want<=cap)return keep(camera);
      const list=hardSolids(anchor);
      if(segmentBlocked(cam,camera,2,list)){
        // Through a wall: hold the old spot (carried along with the owner) for a moment, then cut.
        hold+=step;
        for(let i=0;i<3;i++)out[i]+=cam[i];
        if(hold>=SEAM_HOLD||solidAt(out,0,list))return keep(camera);
        for(let i=0;i<3;i++)cam[i]=out[i];
        return [out[0],out[1],out[2]];
      }
      hold=0;
      const k=cap/want;
      for(let i=0;i<3;i++)cam[i]+=(camera[i]-cam[i])*k;
      return [cam[0],cam[1],cam[2]];
    },
    reset(){have=false;hold=0;}
  };
}
