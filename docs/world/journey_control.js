// What the voice (say_more.js) may ask of a walk, without reaching for the controls on screen. The walk player fills
// `walkControl.current` when it is installed.
import {walkedMetres} from './journey_hud.js';

export const walkControl={current:null};
export const WALK_SPEEDS=['1','5','20'];

// state() → {active, journey, speed, camera, landmark}; toggle/goHome/setSpeed/setCamera are the player's own.
export function createWalkControl({state,toggle,goHome,setSpeed,setCamera}){
  const walking=()=>{const now=state();return now.active&&now.journey?now:null;};
  const play=wanted=>{
    const now=walking();
    if(!now||now.journey.playing===wanted||wanted&&now.journey.sample().finished)return false;
    toggle();return true;
  };
  return {
    pause:()=>play(false),
    resume:()=>play(true),
    goHome(){const now=walking();return !!now&&now.journey.canReturn&&(goHome(),true);},
    setSpeed(value){
      if(!walking()||!WALK_SPEEDS.includes(String(value)))return false;
      setSpeed(String(value));return true;
    },
    setCamera(value){
      if(!walking()||value!=='follow'&&value!=='first')return false;
      setCamera(value);return true;
    },
    /** null when nobody is out walking. */
    status(){
      const now=walking();if(!now)return null;
      const {journey}=now,sample=journey.sample(),total=journey.metres;
      const walked=Math.max(0,Math.min(total,walkedMetres(sample,total)));
      return {stage:sample.label,landmark:now.landmark||'',walkedMetres:walked,leftMetres:total-walked,
        paused:!journey.playing,leftSeconds:Math.max(0,sample.reversed?sample.time:sample.total-sample.time),speed:now.speed,camera:now.camera};
    }
  };
}
