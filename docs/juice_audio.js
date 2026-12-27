import {heard} from './sound_log.js';
import {jrtVoiceOn} from './room_rain_audio.js';
import {quietHours} from './jrt_voice.js';

let context=null;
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
// A hand blender: a steady hum with its overtones and a little rush of air. The activity and the
// sound list use the same one. Returns what has to be stopped.
export function blenderSound(ctx,out=ctx.destination){
 const t=ctx.currentTime,level=ctx.createGain(),tone=ctx.createBiquadFilter();
 level.gain.setValueAtTime(.0001,t);level.gain.exponentialRampToValueAtTime(.03,t+.25);level.connect(out);
 tone.type='lowpass';tone.frequency.value=1100;tone.connect(level);
 const hums=[176,179,354].map(f=>{const o=ctx.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(f*.6,t);
  o.frequency.exponentialRampToValueAtTime(f,t+.3);o.connect(tone);o.start(t);return o;});   // spins up
 const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),data=buffer.getChannelData(0);
 for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
 const air=ctx.createBufferSource(),band=ctx.createBiquadFilter();
 air.buffer=buffer;air.loop=true;band.type='bandpass';band.frequency.value=1700;band.Q.value=.7;
 air.connect(band).connect(level);air.start(t);
 return [...hums,air];
}
let playing=null,idle=0;
function stop(){
 clearTimeout(idle);if(!playing)return;
 const {sources,out}=playing;playing=null;
 try{const t=context.currentTime;out.gain.setValueAtTime(1,t);out.gain.linearRampToValueAtTime(0,t+.15);
  for(const s of sources)s.stop(t+.16);}catch{}
}
// Called every frame while the button is held; it falls silent by itself when the frames stop.
export function juiceMotor(on){
 if(!on||!context||context.state!=='running'||quietHours()||!jrtVoiceOn()||globalThis.document?.hidden)return stop();
 try{
  if(!playing){
   const out=context.createGain();out.connect(context.destination);
   playing={out,sources:blenderSound(context,out)};heard('blender');
  }
  clearTimeout(idle);idle=setTimeout(stop,300);
 }catch{}
}
