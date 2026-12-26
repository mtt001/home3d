// All sounds are synthesized locally. No audio context is created until enabled.
import {heard} from '../sound_log.js';
export const JOURNEY_LEVEL=.55,STREET_LEVEL=.075;
// Each sound: [source, Hz, volume, seconds] parts, started together.
const THUD=['noise',180,.22,.095];
export const JOURNEY={
  bell:[['tone',2430,.033,.16],['tone',3250,.023,.21]],
  scooter:[['noise',310,.14,1.65],['tone',98,.046,1.4]],
  bird:[['tone',2650,.024,.17],['tone',3190,.019,.27]],
  'step-indoor':[THUD],
  lift:[['tone',880,.18,.45],['tone',1320,.06,.4]],
};
/** A step in the street: the thud, a tick that alternates, and every fourth step a scuff. */
export const streetStep=step=>[THUD,['tone',1900+(step%2)*260,.045,.085],...(step%4===0?[['noise',720,.035,.19]]:[])];
export function journeyNoise(ctx){
  const noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*2),ctx.sampleRate);
  const samples=noise.getChannelData(0);let seed=173;
  for(let i=0;i<samples.length;i++){seed=(seed*16807)%2147483647;samples[i]=(seed/2147483647)*2-1;}
  return noise;
}
/** The street noise loop; its gain starts at 0. */
export function streetBed(ctx,noise,dest){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=noise;source.loop=true;filter.type='lowpass';filter.frequency.value=420;
  gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(dest);source.start();
  return {source,gain};
}
export function burstSound(ctx,noise,dest,type,frequency,volume,duration){
  const now=ctx.currentTime,g=ctx.createGain(),filter=ctx.createBiquadFilter();
  filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.7;
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(volume,now+.012);
  g.gain.exponentialRampToValueAtTime(.0001,now+duration);
  let source;
  if(type==='noise'){source=ctx.createBufferSource();source.buffer=noise;source.connect(filter);}
  else{source=ctx.createOscillator();source.type='sine';source.frequency.value=frequency;source.connect(filter);}
  filter.connect(g);g.connect(dest);source.start(now);source.stop(now+duration+.02);
  source.onended=()=>{source.disconnect();filter.disconnect();g.disconnect();};
  return source;
}
export function createJourneyAudio(){
  let ctx=null,master=null,street=null,noise=null,enabled=false,lastStep=null,lastType=null,lastSound=-Infinity;
  let bell=false,passing=false,nextBird=0,onStreet=false;
  function prepare(){
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)return false;
    ctx=new Audio();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
    noise=journeyNoise(ctx);
    street=streetBed(ctx,noise,master).gain;
    return true;
  }
  const play=(key,list=JOURNEY[key])=>{for(const tone of list)burstSound(ctx,noise,master,...tone);heard(key);};
  async function toggle(){
    if(enabled){mute();return false;}
    try{
      if(!ctx&&!prepare())return false;
      await ctx.resume();enabled=true;lastStep=null;lastType=null;lastSound=-Infinity;
      master.gain.setTargetAtTime(JOURNEY_LEVEL,ctx.currentTime,.05);return true;
    }catch{return false;}
  }
  function mute(){
    bell=passing=false;nextBird=0;
    enabled=false;lastStep=null;lastType=null;onStreet=false;
    if(ctx){master.gain.setTargetAtTime(0,ctx.currentTime,.04);street.gain.setTargetAtTime(0,ctx.currentTime,.1);}
  }
  function update(s, gait){
    if(!enabled||!ctx)return;
    const now=ctx.currentTime;
    const outdoors=!!s.playing&&s.type==='outdoor-route';
    street.gain.setTargetAtTime(outdoors ? STREET_LEVEL : 0,now,.25);
    if(outdoors&&!onStreet)heard('street');
    onStreet=outdoors;
    if(s.neighbourhood&&s.playing){
      // Edge-trigger the collar and passing engine. Hysteresis keeps a
      // stopped scooter from retriggering at the edge of earshot.
      if((s.friend||s.sniff)&&!bell){
        play('bell');
      }
      bell=s.friend||s.sniff;
      if(s.scooter<9&&!passing){
        passing=true;
        play('scooter');
      }
      if(s.scooter>14)passing=false;
      if(s.park&&now>=nextBird){
        nextBird=now+5.8;
        play('bird');
      }
    }else{bell=passing=false;}
    const step=Math.floor(s.walkDistance/65);
    // Match the skinned avatar's actual touchdown. With a hidden or
    // unloaded avatar the original distance-based sound still works.
    const touchdown = gait?.tracked ? Boolean(gait.contact) : step !== lastStep;
    if(s.playing&&s.moving&&lastStep!==null&&touchdown&&Math.abs(step-lastStep)<=5&&now-lastSound>.12){
      lastSound=now;
      if(s.type==='outdoor-route')play('step-street',streetStep(step));
      else play('step-indoor');
    }
    if(s.playing&&s.type==='lift-open'&&lastType!=='lift-open'){
      play('lift');
    }
    lastStep=step;lastType=s.type;
  }
  return {toggle,mute,update,get enabled(){return enabled;},dispose(){mute();ctx?.close();ctx=null;}};
}
