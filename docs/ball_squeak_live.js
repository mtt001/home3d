import {unlockJuiceAudio} from './juice_audio.js';
import {jrtVoiceOn} from './room_rain_audio.js';
import {quietHours} from './jrt_voice.js';
import {squeakSound} from './ball_squeak_audio.js';

let playing=null;
export const unlockBallSqueak=()=>unlockJuiceAudio();
export function stopBallSqueak(){
  if(playing){try{playing.stop();}catch{} playing=null;}
}
export const ballSoundAllowed=(on=jrtVoiceOn())=>on&&!quietHours()&&!globalThis.document?.hidden;
export function playBallSqueak(variant){
  if(!ballSoundAllowed())return;
  const ctx=unlockJuiceAudio();
  if(!ctx||ctx.state!=='running')return;
  try{
    stopBallSqueak();
    const source=squeakSound(ctx,ctx.destination,variant,true);
    playing=source;source.onended=()=>{if(playing===source)playing=null;source.disconnect();};
  }catch{}
}
