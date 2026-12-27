import {jrtVoiceOn} from './room_rain_audio.js';
import {quietHours} from './jrt_voice.js';

let context=null,until=0;
// Called synchronously from the menu or command gesture.
export function unlockJuiceAudio(win=globalThis.window){
 const Audio=win?.AudioContext||win?.webkitAudioContext;
 if(!Audio||!jrtVoiceOn(win.document))return null;
 try{
  if(!context||context.state==='closed')context=new Audio();
  if(context.state!=='running')context.resume()?.catch?.(()=>{});
  return context;
 }catch{return null;}
}
export function juiceMotor(on){
 if(!on||!context||context.state!=='running'||quietHours()||!jrtVoiceOn()||globalThis.document?.hidden)return;
 try{
  const t=context.currentTime;if(t<until-.07)return;
  const osc=context.createOscillator(),gain=context.createGain(),filter=context.createBiquadFilter();
  osc.type='sawtooth';osc.frequency.value=125;filter.type='lowpass';filter.frequency.value=420;
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.008,t+.035);
  gain.gain.exponentialRampToValueAtTime(.0001,t+.16);
  osc.connect(filter).connect(gain).connect(context.destination);osc.start(t);osc.stop(t+.17);until=t+.17;
 }catch{}
}
